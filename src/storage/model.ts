export type Language = 'en' | 'fa';
export type Theme = 'system' | 'light' | 'dark';
export type PageSize = 'A4' | 'Letter';
export type Direction = 'auto' | 'ltr' | 'rtl';

export type Preferences = {
  id: 'preferences';
  theme: Theme;
  motion: 'system' | 'reduced';
  language: Language;
  documentLanguage: Language;
  documentDirection: Direction;
  pageSize: PageSize;
  zoom: number;
  librarySidebar: boolean;
  editorOutline: boolean;
  editorInspector: boolean;
  view: 'grid' | 'list';
  librarySort: 'date' | 'name' | 'size';
  libraryFilter: 'any' | 'starred' | 'unfiled';
};

export const defaults: Preferences = {
  id: 'preferences',
  theme: 'system', motion: 'system', language: 'en', documentLanguage: 'en',
  documentDirection: 'auto', pageSize: 'A4', zoom: 100,
  librarySidebar: true, editorOutline: true, editorInspector: true, view: 'grid',
  librarySort: 'date', libraryFilter: 'any',
};

export type Folder = { id: string; name: string; createdAt: number };
export type DocumentRecord = {
  id: string;
  name: string;
  folderId: string | null;
  originalName: string;
  size: number;
  importedAt: number;
  updatedAt: number;
  openedAt: number | null;
  trashedAt: number | null;
  favorite: boolean;
  currentRevisionId: string;
};
export type Original = { documentId: string; bytes: ArrayBuffer };
export type Revision = { id: string; documentId: string; createdAt: number; bytes: ArrayBuffer | null };
export type Recovery = { documentId: string; revisionId: string; createdAt: number };
export type Template = { id: string; name: string; locale: Language; pageSize: PageSize };
export type PreparedDocument = { filename: string; bytes: ArrayBuffer };

export type Workspace = {
  documents: DocumentRecord[];
  folders: Folder[];
  templates: Template[];
  preferences: Preferences;
};
export type Snapshot = Workspace & { originals: Original[]; revisions: Revision[]; recovery: Recovery[] };

export class WorkspaceError extends Error {
  constructor(public readonly code: 'name' | 'duplicate' | 'missing' | 'conflict' | 'invalid-docx' | 'unsupported-docx' | 'invalid-backup' | 'limit') {
    super(code);
    this.name = 'WorkspaceError';
  }
}

export function checkedName(value: string) {
  const name = value.trim().normalize('NFC');
  if (!name || name.length > 255 || /[\u0000-\u001f\u007f]/u.test(name)) throw new WorkspaceError('name');
  return name;
}

export function checkedOriginalFilename(value: string) {
  if (value.length > 255 || !/\.docx$/i.test(value) || /[/\\\u0000-\u001f\u007f]/u.test(value)) {
    throw new WorkspaceError('invalid-docx');
  }
  return value;
}
