import { readFile } from 'node:fs/promises';
import { catalogSchema, describeZodError } from '../server/schema';

const file = process.argv[2] ?? new URL('../data/restaurants.json', import.meta.url);
const result = catalogSchema.safeParse(JSON.parse(await readFile(file, 'utf8')));
if (!result.success) {
  console.error(`데이터 오류: ${describeZodError(result.error)}`);
  process.exit(1);
}
const { restaurants } = result.data;
console.log(`정상: 식당 ${restaurants.length}곳, 메뉴 ${restaurants.flatMap((r) => r.menus).length}개`);
