export type ToolCategoryId =
  | 'pdf'
  | 'image'
  | 'application'
  | 'student'
  | 'converter'
  | 'ai';

export type ProcessingMode = 'local' | 'ai-optional';

export interface ToolDefinition {
  id: string;
  name: string;
  shortName: string;
  description: string;
  category: ToolCategoryId;
  processing: ProcessingMode;
  keywords: string[];
  acceptedFormats?: string;
  popular?: boolean;
  iconName: string;
  instructions: string[];
  relatedIds: string[];
}

export interface CategoryDefinition {
  id: ToolCategoryId;
  name: string;
  shortName: string;
  description: string;
  iconName: string;
}

export type AppRoute =
  | { page: 'home' }
  | { page: 'all-tools' }
  | { page: 'category'; category: ToolCategoryId }
  | { page: 'tool'; toolId: string }
  | { page: 'info'; slug: InfoPageSlug };

export type InfoPageSlug =
  | 'about'
  | 'privacy'
  | 'terms'
  | 'faq'
  | 'formats'
  | 'how-it-works'
  | 'contact';
