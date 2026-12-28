import { Injectable } from '@nestjs/common';
import * as Y from 'yjs';
import { CollabRepository } from './collab.repository.js';

/** Собирает документ доски из БД: снапшот + остаток лога (Р-34). */
@Injectable()
export class DocumentLoader {
  constructor(private readonly repository: CollabRepository) {}

  async load(boardId: string): Promise<Y.Doc> {
    const { document, updates } = await this.repository.loadDocument(boardId);

    const doc = new Y.Doc();
    try {
      if (document) Y.applyUpdate(doc, document.state);
      // порядок строк не важен, Yjs разберётся сам
      for (const { update } of updates) Y.applyUpdate(doc, update);
    } catch (error) {
      // битую строку не пропускаем: иначе отдадим доску без части правок
      doc.destroy();
      throw new Error(`Failed to build document of board ${boardId}`, {
        cause: error,
      });
    }

    return doc;
  }
}
