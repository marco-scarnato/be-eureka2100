import { hashPassword } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { resolveDirectDatabaseUrl } from '../config/env.js';
import { CURRENT_PRIVACY_POLICY_VERSION } from '../config/privacy.js';
import { accounts, users, type UserRole } from '../db/schema.js';
import { nicknameSchema, sanitizeNicknameBase } from '../lib/validation.js';

function getArg(name: string): string | undefined {
	const prefix = `--${name}=`;
	const hit = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
	return hit ? hit.slice(prefix.length).trim() : undefined;
}

async function main(): Promise<void> {
	const rawEmail = getArg('email');
	if (!rawEmail) {
		throw new Error(
			'Uso: npm run admin:bootstrap -- --email=admin@esempio.it [--role=super_admin|admin] [--password=...] [--nickname=...]'
		);
	}
	const email = rawEmail.toLowerCase();
	const roleArg = getArg('role') ?? 'super_admin';
	if (roleArg !== 'admin' && roleArg !== 'super_admin') {
		throw new Error('Il ruolo deve essere "admin" oppure "super_admin".');
	}
	const targetRole: UserRole = roleArg;
	const password = getArg('password');
	const rawNickname = getArg('nickname');

	const pool = new Pool({ connectionString: resolveDirectDatabaseUrl() });
	const db = drizzle(pool);

	try {
		const [existing] = await db
			.select()
			.from(users)
			.where(sql`lower(${users.email}) = lower(${email})`)
			.limit(1);

		const now = new Date();
		if (existing) {
			await db
				.update(users)
				.set({
					role: targetRole,
					emailVerified: true,
					updatedAt: now
				})
				.where(eq(users.id, existing.id));

			console.log(
				`[admin:bootstrap] Utente esistente ${existing.email} aggiornato a ruolo "${targetRole}" (id=${existing.id}).`
			);
			return;
		}

		if (!password || password.length < 8) {
			throw new Error(
				'Utente non trovato: specifica --password=<minimo 8 caratteri> per creare il nuovo account admin.'
			);
		}

		const candidateNickname = rawNickname
			? nicknameSchema.parse(rawNickname)
			: `${sanitizeNicknameBase(email.split('@')[0]).slice(0, 15)}_${Math.floor(1000 + Math.random() * 9000)}`;

		const passwordHash = await hashPassword(password);
		const userId = randomUUID();

		await db.transaction(async (tx) => {
			await tx.insert(users).values({
				id: userId,
				name: candidateNickname,
				email,
				emailVerified: true,
				nickname: candidateNickname,
				nicknameConfirmed: true,
				role: targetRole,
				privacyAccepted: true,
				privacyAcceptedAt: now,
				privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
				marketingOptIn: false,
				createdAt: now,
				updatedAt: now
			});

			await tx.insert(accounts).values({
				id: randomUUID(),
				accountId: userId,
				providerId: 'credential',
				userId,
				password: passwordHash,
				createdAt: now,
				updatedAt: now
			});
		});

		console.log(
			`[admin:bootstrap] Nuovo account ${targetRole} creato: ${email} (@${candidateNickname}, id=${userId}).`
		);
	} finally {
		await pool.end();
	}
}

main().catch((err) => {
	console.error('[admin:bootstrap] Errore:', err instanceof Error ? err.message : err);
	process.exit(1);
});
