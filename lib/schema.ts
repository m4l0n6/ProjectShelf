import { z } from 'zod';

/** Turns pasted links (missing https://, git@... form) into web URLs. */
export function normalizeUrl(input: string) {
  const value = input.trim();
  if (!value) return '';
  const ssh = value.match(/^(?:ssh:\/\/)?git@([^:/]+)[:/](.+?)(?:\.git)?\/?$/i);
  if (ssh) return `https://${ssh[1]}/${ssh[2]}`;
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(value)) return value;
  if (/^(localhost|127\.0\.0\.1)(?=[:/]|$)/i.test(value)) return `http://${value}`;
  return `https://${value}`;
}

const urlSchema = z
  .string()
  .transform(normalizeUrl)
  .refine(
    (value) => !value || (URL.canParse(value) && /^https?:$/.test(new URL(value).protocol)),
    'Invalid link',
  );

const todoSchema = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1, 'Todo cannot be empty'),
  done: z.boolean(),
});

export const projectSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Enter a project name'),
  group: z.enum(['personal', 'company']),
  repoUrl: urlSchema.default(''),
  prodUrl: urlSchema.default(''),
  stagingUrl: urlSchema.default(''),
  note: z.string().default(''),
  todos: z.array(todoSchema).default([]),
  progress: z.int().min(0).max(100).default(0),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const projectInputSchema = projectSchema.omit({ id: true, createdAt: true, updatedAt: true });

export const ideaSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1, 'Enter a title'),
  note: z.string().default(''),
  createdAt: z.number(),
});

export const backupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  projects: z.array(projectSchema),
  ideas: z.array(ideaSchema),
});

export type Todo = z.infer<typeof todoSchema>;
export type Project = z.infer<typeof projectSchema>;
export type ProjectInput = z.infer<typeof projectInputSchema>;
export type Group = Project['group'];
export type Idea = z.infer<typeof ideaSchema>;
export type Backup = z.infer<typeof backupSchema>;

export const GROUP_LABEL: Record<Group, string> = { personal: 'Personal', company: 'Company' };
