export interface Comment {
  id: number;
  parent: number | null;
  user: string;
  date: string;
  comment: string;
  dateLabel?: string; // as Django wrote it into the page; the API has none
}

export interface CommentMeta {
  content_type: string;
  object_pk: string;
  timestamp: string;
  security_hash: string;
  postCommentUrl: URL | string;
  csrfToken: string;
  commentsAreEnabled: boolean;
}

export interface CommentResponse {
  success: boolean;
  action: string;
  errors: Record<string, string> | string;
  object_id: string;
  parent_id: string | null;
  comment_id: string;
  /** Only sent to staff: whether the saved comment is not public. */
  is_moderated?: boolean;
  /** Sent to every commenter (django-cast 0.2.71+): the comment is held for approval, not published. */
  awaiting_approval?: boolean;
  html: string;
  use_threadedcomments: boolean;
}

export interface CommentInputData {
  parent: string;
  comment: string;
  name: string;
  email: string;
  title: string;
}

export interface CommentFormData {
  [key: string]: string;
  content_type: string;
  object_pk: string;
  comment: string;
  name: string;
  email: string;
  title: string;
  security_hash: string;
  timestamp: string;
  parent: string;
}

export interface CommentSecurityData {
  content_type: string;
  object_pk: string;
  timestamp: string;
  security_hash: string;
}

export type RefreshCommentSecurity = () => Promise<CommentSecurityData | undefined>;

export interface Post {
  id: number;
  title: string;
  visible_date: string;
  html_overview: string;
  html_detail: string;
  comments_are_enabled: boolean;
  comments: Comment[];
  comments_security_data: CommentSecurityData,
  meta: {
    type: string;
    detail_url: string;
    html_url: string;
    slug: string;
    first_published_at: string;
  };
}

export interface PostsFromApi {
  meta: {
    total_count: number;
  };
  items: Post[];
}

export interface Facet {
  slug: string;
  name: string;
  count: number;
}
