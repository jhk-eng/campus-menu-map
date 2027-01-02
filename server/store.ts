import { randomUUID } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Inquiry } from '../src/types/Inquiry';
import type { StoredUser } from './accounts';
import type { Catalog, Menu, Restaurant } from '../src/types/Restaurant';
import { catalogSchema } from './schema';

/** JSON 파일 저장소. 쓰기는 한 번에 하나씩, 임시 파일을 거쳐 교체한다. 서버 프로세스 1개를 전제로 한다. */
export function createStore(dataDir: string) {
  const catalogFile = path.join(dataDir, 'restaurants.json');
  const inquiriesFile = path.join(dataDir, 'inquiries.json');
  const usersFile = path.join(dataDir, 'users.json');
  let queue: Promise<unknown> = Promise.resolve();

  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task);
    queue = result.catch(() => undefined);
    return result;
  }

  async function writeJson(file: string, value: unknown) {
    const temporary = `${file}.${randomUUID()}.tmp`;
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    await rename(temporary, file);
  }

  const readCatalog = async (): Promise<Catalog> =>
    catalogSchema.parse(JSON.parse(await readFile(catalogFile, 'utf8')));

  /** 아직 없는 파일은 빈 목록으로 본다 */
  async function readList<T>(file: string): Promise<T[]> {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as T[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }

  const readInquiries = () => readList<Inquiry>(inquiriesFile);
  const readUsers = () => readList<StoredUser>(usersFile);

  return {
    readCatalog,
    readUsers,
    /** change가 목록을 직접 고친다. 거짓 값을 돌려주면 바뀐 것이 없다고 보고 저장하지 않는다 */
    updateUsers: <T>(change: (users: StoredUser[]) => T): Promise<T> =>
      exclusive(async () => {
        const users = await readUsers();
        const result = change(users);
        if (result) await writeJson(usersFile, users);
        return result;
      }),
    readInquiries,
    addInquiry: (input: Omit<Inquiry, 'id' | 'createdAt'>) =>
      exclusive(async () => {
        const inquiry: Inquiry = { id: randomUUID(), createdAt: new Date().toISOString(), ...input };
        await writeJson(inquiriesFile, [...(await readInquiries()), inquiry]);
      }),
    replaceMenus: (restaurantId: string, menus: Menu[]): Promise<Restaurant | null> =>
      exclusive(async () => {
        const catalog = await readCatalog();
        const restaurant = catalog.restaurants.find((r) => r.id === restaurantId);
        if (!restaurant) return null;
        restaurant.menus = menus;
        catalog.meta.updatedAt = new Date().toISOString().slice(0, 10);
        await writeJson(catalogFile, catalog);
        return restaurant;
      }),
  };
}

export type Store = ReturnType<typeof createStore>;
