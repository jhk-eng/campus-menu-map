import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { describeOpeningStatus, getOpeningStatus } from '../src/services/OpeningHoursService';
import { MAX_PICKS, QUESTION_MAX, type ChatTurn } from '../src/types/Account';
import type { Catalog } from '../src/types/Restaurant';

export interface AiConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

export const recommendSchema = z.object({
  question: z.string().trim().min(1).max(QUESTION_MAX),
  /** 식당별 직선거리(m). 사용자의 좌표는 받지 않는다 */
  distances: z.record(z.string(), z.number().int().nonnegative()).default({}),
  /** "그중 더 싼 거"처럼 이어지는 질문을 위한 직전 대화 */
  history: z.array(z.object({ question: z.string().max(QUESTION_MAX), answer: z.string().max(600) })).max(3).default([]),
});
export type RecommendRequest = z.infer<typeof recommendSchema>;

/** 사용자에게 보여줄 문장을 담은 오류 */
export class AiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const TIMEOUT_MS = 25_000;
const FALLBACK = '그동안은 검색과 필터로 찾아주세요.';

const INSTRUCTION = `너는 대학교 주변 메뉴 추천 도우미다. 아래 메뉴 목록에 있는 것만 추천한다.
- 사용자가 말한 조건을 모두 확인하고, 잘 맞는 순서대로 picks에 최대 6개를 담는다. 조건에 맞지 않는 메뉴로 개수를 채우지 않는다.
- 비슷한 정도로 맞으면 서로 다른 종류의 메뉴를 섞는다.
- reason은 그 메뉴가 조건에 맞는 이유를 한국어 존댓말 한 문장, 35자 이내로 쓴다.
- 목록에 없는 사실(맛 평가, 재료, 양, 열량, 영업 여부)을 확인된 것처럼 쓰지 않는다. 메뉴 이름으로 짐작했다면 "이름으로 보아"처럼 밝힌다.
- 알레르기나 식이 제한은 목록으로 확인할 수 없다. 이런 조건이 있으면 message에 매장에 꼭 확인하라고 쓴다.
- 사용자가 금액 조건을 말했으면 원 단위로 maxPrice(이하)와 minPrice(이상)에 적고, 없으면 null로 둔다. 거리는 직선거리이며 모르면 지어내지 않는다.
- message는 추천을 한 문장으로 요약한다. 맞는 메뉴가 없거나 메뉴 추천과 관계없는 말이면 picks를 비우고 message에 이유나 다시 물어볼 방법을 한 문장으로 쓴다.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    message: { type: 'STRING' },
    maxPrice: { type: 'INTEGER', nullable: true },
    minPrice: { type: 'INTEGER', nullable: true },
    picks: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { no: { type: 'INTEGER' }, reason: { type: 'STRING' } },
        required: ['no', 'reason'],
      },
    },
  },
  required: ['message', 'maxPrice', 'minPrice', 'picks'],
};

const answerSchema = z.object({
  message: z.string(),
  maxPrice: z.number().nullish(),
  minPrice: z.number().nullish(),
  picks: z.array(z.object({ no: z.number(), reason: z.string() })),
});

const responseSchema = z.object({
  candidates: z.array(z.object({
    content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })).optional() }).optional(),
  })).min(1),
});

const oneLine = (text: string, max: number) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

async function callGemini(config: AiConfig, body: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/v1beta/models/${encodeURIComponent(config.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return await response.json();
  } catch (error) {
    console.error('AI 호출 실패:', (error as Error).message);
    throw new AiError(`AI가 답하지 못했어요. 잠시 후 다시 물어봐 주세요. ${FALLBACK}`, 502);
  }
  // 원인은 서버 기록에만 남기고, 화면에는 할 수 있는 일을 알린다.
  const detail = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  console.error(`AI 호출 실패: HTTP ${response.status} ${detail?.error?.message ?? ''}`);
  if (response.status === 429) throw new AiError(`AI 사용 한도를 넘었어요. 잠시 후 다시 물어봐 주세요. ${FALLBACK}`, 503);
  if (response.status >= 500) throw new AiError(`AI 서버가 바빠요. 잠시 후 다시 물어봐 주세요. ${FALLBACK}`, 502);
  throw new AiError(`AI 설정에 문제가 있어요. 운영자는 서버의 API 키와 모델 이름을 확인해주세요. ${FALLBACK}`, 502);
}

export async function recommend(config: AiConfig, catalog: Catalog, request: RecommendRequest, now = new Date()): Promise<ChatTurn> {
  const items = catalog.restaurants.flatMap((restaurant) => restaurant.menus.map((menu) => ({ menu, restaurant })));
  const list = items.map(({ menu, restaurant: r }, no) => {
    const { label, detail } = describeOpeningStatus(getOpeningStatus(r.hours, now));
    const distance = request.distances[r.id];
    return [
      no,
      menu.name,
      `${menu.price}원`,
      r.name,
      [r.type === 'cafe' ? '카페' : '식당', r.category].filter(Boolean).join('·'),
      r.area === 'inside' ? '캠퍼스 안' : '캠퍼스 밖',
      distance === undefined ? '거리 모름' : `${distance}m`,
      r.rating === null ? '별점 모름' : `별점 ${r.rating}`,
      label ? `${label} ${detail}`.trim() : '영업 여부 모름',
    ].join(' | ');
  });

  const raw = await callGemini(config, {
    systemInstruction: {
      parts: [{ text: `${INSTRUCTION}\n\n메뉴 목록 (번호 | 메뉴 | 가격 | 식당 | 종류 | 위치 | 직선거리 | 별점 | 영업)\n${list.join('\n')}` }],
    },
    contents: [
      ...request.history.flatMap(({ question, answer }) => [
        { role: 'user', parts: [{ text: question }] },
        { role: 'model', parts: [{ text: answer || '추천한 메뉴 없음' }] },
      ]),
      { role: 'user', parts: [{ text: request.question }] },
    ],
    generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA },
  });

  let answer: z.infer<typeof answerSchema>;
  try {
    const parts = responseSchema.parse(raw).candidates[0].content?.parts ?? [];
    answer = answerSchema.parse(JSON.parse(parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('')));
  } catch {
    console.error('AI 답의 형식이 맞지 않음');
    throw new AiError(`AI의 답을 읽지 못했어요. 조금 다르게 물어봐 주세요. ${FALLBACK}`, 502);
  }

  // 이름과 가격은 데이터에서 가져오고, 없는 번호나 금액 조건을 어긴 메뉴는 버린다.
  const { maxPrice, minPrice } = answer;
  const picks = [...new Map(answer.picks.map((p) => [p.no, p])).values()]
    .flatMap(({ no, reason }) => {
      const item = items[no];
      if (!item || (maxPrice != null && item.menu.price > maxPrice) || (minPrice != null && item.menu.price < minPrice)) return [];
      const { menu, restaurant } = item;
      return [{
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        menuName: menu.name,
        price: menu.price,
        ...(menu.image && { image: menu.image }),
        reason: oneLine(reason, 80),
      }];
    })
    .slice(0, MAX_PICKS);

  const message = picks.length === 0 && answer.picks.length > 0
    ? '조건에 맞는 메뉴를 찾지 못했어요. 조건을 조금 줄여서 다시 물어봐 주세요.'
    : oneLine(answer.message, 200) || (picks.length ? '이런 메뉴는 어때요?' : '조건을 조금 더 자세히 알려주세요.');
  return { id: randomUUID(), createdAt: now.toISOString(), question: request.question, message, picks };
}
