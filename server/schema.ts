import { z } from 'zod';
import { isValidMaxPrice } from '../src/services/MenuQueryService';
import type { SavedFilters } from '../src/types/Account';
import { WEEKDAYS, type Catalog, type Menu } from '../src/types/Restaurant';

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, '영문 소문자, 숫자, 하이픈만 쓸 수 있어요');
const openTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM 형식이어야 해요');
const closeTime = z.union([openTime, z.literal('24:00')]);

const httpsUrl = z.url({ protocol: /^https$/ });
const coordinates = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

const timeRange = z
  .object({ open: openTime, close: closeTime })
  .refine((r) => r.open !== r.close, '시작과 종료가 같아요. 24시간 영업은 00:00~24:00으로 적어주세요');

const day = z.array(timeRange).nullable();
const timezone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, '알 수 없는 시간대예요');

export const menusSchema: z.ZodType<Menu[]> = z
  .array(
    z.object({
      id,
      name: z.string().trim().min(1, '메뉴명을 적어주세요').max(60),
      price: z.number().int('가격은 원 단위 정수여야 해요').min(0).max(1_000_000),
      image: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}\.webp$/, 'public/menu-images 안의 webp 파일 이름이어야 해요').optional(),
      priceNote: z.string().trim().min(1).max(60).optional(),
      sourceUrl: httpsUrl.optional(),
    }),
  )
  .max(200)
  .refine((menus) => new Set(menus.map((m) => m.id)).size === menus.length, '메뉴 id가 겹쳐요');

export const catalogSchema: z.ZodType<Catalog> = z.object({
  meta: z.object({
    isDemo: z.boolean(),
    source: z.string().min(1),
    updatedAt: z.iso.date(),
    notice: z.string().min(1).optional(),
    sources: z.array(z.object({ name: z.string().min(1), url: httpsUrl })).optional(),
  }),
  campus: z.object({ name: z.string().min(1), center: coordinates, radiusM: z.number().positive().optional() }),
  restaurants: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(60),
        type: z.enum(['cafe', 'restaurant']),
        area: z.enum(['inside', 'outside']),
        rating: z.number().min(0).max(5).nullable(),
        location: coordinates.nullable(),
        hours: z
          .object({
            timezone: timezone.optional(),
            weekly: z.record(z.enum(WEEKDAYS), day),
            closedDates: z.array(z.iso.date()).optional(),
          })
          .nullable(),
        hoursNote: z.string().min(1).max(200).optional(),
        category: z.string().min(1).max(40).optional(),
        address: z.string().min(1).max(120).optional(),
        menus: menusSchema,
      }),
    )
    .refine((list) => new Set(list.map((r) => r.id)).size === list.length, '식당 id가 겹쳐요'),
});

export const describeZodError = (error: z.ZodError) =>
  error.issues.map((i) => `${i.path.join('.') || '전체'}: ${i.message}`).join(' / ');

const unique = <T,>(list: T[]) => new Set(list).size === list.length;

export const filtersSchema: z.ZodType<SavedFilters> = z.object({
  types: z.array(z.enum(['cafe', 'restaurant'])).refine(unique),
  areas: z.array(z.enum(['inside', 'outside'])).refine(unique),
  maxPrice: z.number().refine(isValidMaxPrice, '1,000원 단위여야 해요').nullable(),
  sorts: z.array(z.enum(['price', 'distance', 'rating'])).refine(unique),
});
