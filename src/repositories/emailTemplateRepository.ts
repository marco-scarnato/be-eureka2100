import { desc, eq } from 'drizzle-orm';
import { getDb, type AppDatabase } from '../db/index.js';
import { emailTemplates } from '../db/schema.js';

export interface EmailTemplateRecord {
	id: string;
	name: string;
	slug: string;
	filename: string;
	description: string | null;
	defaultSubject: string;
	defaultPreviewText: string | null;
	htmlContent: string;
	variables: string[];
	createdByUserId: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface CreateEmailTemplateInput {
	name: string;
	slug: string;
	filename: string;
	description?: string | null;
	defaultSubject: string;
	defaultPreviewText?: string | null;
	htmlContent: string;
	variables: string[];
	createdByUserId: string | null;
}

export interface UpdateEmailTemplateInput {
	name?: string;
	description?: string | null;
	defaultSubject?: string;
	defaultPreviewText?: string | null;
	htmlContent?: string;
	filename?: string;
	variables?: string[];
}

export interface EmailTemplateRepository {
	list(): Promise<EmailTemplateRecord[]>;
	getById(id: string): Promise<EmailTemplateRecord | null>;
	create(input: CreateEmailTemplateInput): Promise<EmailTemplateRecord>;
	update(id: string, input: UpdateEmailTemplateInput): Promise<EmailTemplateRecord | null>;
	delete(id: string): Promise<boolean>;
}

function toRecord(row: typeof emailTemplates.$inferSelect): EmailTemplateRecord {
	return {
		id: row.id,
		name: row.name,
		slug: row.slug,
		filename: row.filename,
		description: row.description ?? null,
		defaultSubject: row.defaultSubject,
		defaultPreviewText: row.defaultPreviewText ?? null,
		htmlContent: row.htmlContent,
		variables: Array.isArray(row.variables) ? row.variables : [],
		createdByUserId: row.createdByUserId ?? null,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString()
	};
}

export function createEmailTemplateRepository(
	dbProvider: () => AppDatabase = getDb
): EmailTemplateRepository {
	return {
		async list(): Promise<EmailTemplateRecord[]> {
			const db = dbProvider();
			const rows = await db.select().from(emailTemplates).orderBy(desc(emailTemplates.updatedAt));
			return rows.map(toRecord);
		},

		async getById(id: string): Promise<EmailTemplateRecord | null> {
			const db = dbProvider();
			const [row] = await db
				.select()
				.from(emailTemplates)
				.where(eq(emailTemplates.id, id))
				.limit(1);
			return row ? toRecord(row) : null;
		},

		async create(input: CreateEmailTemplateInput): Promise<EmailTemplateRecord> {
			const db = dbProvider();
			const [row] = await db
				.insert(emailTemplates)
				.values({
					name: input.name,
					slug: input.slug,
					filename: input.filename,
					description: input.description ?? null,
					defaultSubject: input.defaultSubject,
					defaultPreviewText: input.defaultPreviewText ?? null,
					htmlContent: input.htmlContent,
					variables: input.variables,
					createdByUserId: input.createdByUserId
				})
				.returning();
			return toRecord(row!);
		},

		async update(id: string, input: UpdateEmailTemplateInput): Promise<EmailTemplateRecord | null> {
			const db = dbProvider();
			const patch: Partial<typeof emailTemplates.$inferInsert> = {
				updatedAt: new Date()
			};
			if (input.name !== undefined) patch.name = input.name;
			if (input.description !== undefined) patch.description = input.description;
			if (input.defaultSubject !== undefined) patch.defaultSubject = input.defaultSubject;
			if (input.defaultPreviewText !== undefined)
				patch.defaultPreviewText = input.defaultPreviewText;
			if (input.htmlContent !== undefined) patch.htmlContent = input.htmlContent;
			if (input.filename !== undefined) patch.filename = input.filename;
			if (input.variables !== undefined) patch.variables = input.variables;

			const [row] = await db
				.update(emailTemplates)
				.set(patch)
				.where(eq(emailTemplates.id, id))
				.returning();
			return row ? toRecord(row) : null;
		},

		async delete(id: string): Promise<boolean> {
			const db = dbProvider();
			const deleted = await db
				.delete(emailTemplates)
				.where(eq(emailTemplates.id, id))
				.returning({ id: emailTemplates.id });
			return deleted.length > 0;
		}
	};
}

export const emailTemplateRepository = createEmailTemplateRepository();
