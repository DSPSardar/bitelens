import { create } from 'zustand';

interface SessionState {
  ready: boolean;
  userId: string | null;
  setUser: (userId: string | null) => void;
}

export const useSession = create<SessionState>()((set) => ({
  ready: false,
  userId: null,
  setUser: (userId) => set({ userId, ready: true }),
}));
