import type { AppSettings, Question, Session, UnitId } from '../types';

export interface PageProps {
  session: Session;
  update: (patch: Partial<Session> | ((s: Session) => Partial<Session>)) => void;
  navigate: (path: string) => void;
  settings: AppSettings;
  saveSettings: (patch: Partial<AppSettings>) => void;
  questions: Question[];
}

export interface HomeProps {
  sessions: Session[];
  settings: AppSettings;
  saveSettings: (patch: Partial<AppSettings>) => void;
  onStart: (unitId: UnitId, scaffold: 1 | 2 | 3, mode: 'demo' | 'live') => void;
  onResume: (id: string) => void;
  navigate: (path: string) => void;
}