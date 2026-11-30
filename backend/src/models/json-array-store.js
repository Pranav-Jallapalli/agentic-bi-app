import fs from 'node:fs/promises';
import path from 'node:path';

export const createJsonArrayStore = ({ filePath, readErrorMessage, writeErrorMessage }) => ({
  load: async () => {
    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      const content = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      if (error.code === 'ENOENT') {
        await fs.writeFile(filePath, JSON.stringify([], null, 2));
        return [];
      }

      console.warn(readErrorMessage, error.message);
      return [];
    }
  },
  persist: async (items) => {
    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(items, null, 2));
    } catch (error) {
      console.warn(writeErrorMessage, error.message);
    }
  },
});
