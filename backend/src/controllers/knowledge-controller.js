import { randomUUID } from 'node:crypto';

export const createKnowledgeController = ({
  loadDocuments,
  persistDocuments,
  loadPublicKnowledge,
  isRagConfigured,
  searchKnowledgeDocuments,
  callMLService,
}) => ({
  listDocuments: async (_req, res) => {
    const userDocuments = await loadDocuments();
    const publicDocuments = await loadPublicKnowledge();
    return res.json({ documents: [...publicDocuments, ...userDocuments] });
  },

  createDocument: async (req, res) => {
    const { title, content, tags } = req.body || {};

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'A document title is required.' });
    }

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'Document content is required.' });
    }

    const documents = await loadDocuments();
    const document = {
      id: randomUUID(),
      title: title.trim(),
      content: content.trim(),
      tags: Array.isArray(tags) ? tags.map((tag) => String(tag).trim()).filter(Boolean) : [],
      createdAt: new Date().toISOString(),
    };

    documents.unshift(document);
    await persistDocuments(documents);
    return res.status(201).json({ document });
  },

  searchDocuments: async (req, res) => {
    const { query } = req.body || {};

    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ error: 'A search query is required.' });
    }

    if (!isRagConfigured()) {
      return res.status(503).json({ error: 'Semantic search requires GEMINI_API_KEY.' });
    }

    try {
      const documents = await searchKnowledgeDocuments(query, 5);
      return res.json({ documents, total: documents.length });
    } catch (error) {
      console.error('RAG search failed:', error.message);
      return res.status(503).json({ error: 'Knowledge search is unavailable. Check PostgreSQL, pgvector, and Gemini configuration.' });
    }
  },

  analyzeDefault: async (_req, res) => {
    try {
      const defaultRows = [
        { product: 'Product A', revenue: 210000 },
        { product: 'Product B', revenue: 180000 },
        { product: 'Product C', revenue: 95000 },
      ];

      const result = await callMLService(defaultRows, ['default trend analysis']);
      return res.json(result);
    } catch (error) {
      console.error('ML analysis failed:', error.message);
      return res.status(500).json({ error: 'ML service unavailable.' });
    }
  },

  analyze: async (req, res) => {
    const { rows = [], contextNotes = [] } = req.body || {};

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Rows are required for ML analysis.' });
    }

    try {
      const result = await callMLService(rows, Array.isArray(contextNotes) ? contextNotes : [String(contextNotes)]);
      return res.json(result);
    } catch (error) {
      console.error('ML analysis failed:', error.message);
      return res.status(500).json({ error: 'ML service unavailable.' });
    }
  },
});
