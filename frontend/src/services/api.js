export const API_BASE = import.meta.env.VITE_API_BASE || (
  typeof window !== 'undefined' && window.location.hostname !== 'localhost'
    ? 'http://agentic-bi-backend-lb-756255764.ap-southeast-2.elb.amazonaws.com'
    : 'http://localhost:5001'
);
