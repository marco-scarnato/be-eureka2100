import { AppError } from '../lib/errors.js';
import { nicknameSchema } from '../lib/validation.js';
import {
	userRepository as defaultUserRepository,
	type UserProfile,
	type UserRepository
} from '../repositories/userRepository.js';

export interface NicknameAvailability {
	nickname: string;
	available: boolean;
	reason?: 'invalid_format' | 'taken';
}

export interface UserService {
	getProfile(userId: string): Promise<UserProfile>;
	updateNickname(userId: string, rawNickname: string): Promise<UserProfile>;
	checkNicknameAvailability(
		rawNickname: string,
		excludeUserId?: string
	): Promise<NicknameAvailability>;
	deleteAccount(userId: string): Promise<void>;
}

export function createUserService(repo: UserRepository = defaultUserRepository): UserService {
	return {
		async getProfile(userId: string): Promise<UserProfile> {
			const user = await repo.findById(userId);
			if (!user) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Profilo utente non trovato');
			}
			return user;
		},

		async updateNickname(userId: string, rawNickname: string): Promise<UserProfile> {
			const nickname = nicknameSchema.parse(rawNickname);
			const taken = await repo.isNicknameTaken(nickname, userId);
			if (taken) {
				throw new AppError(409, 'NICKNAME_TAKEN', 'Questo nickname è già in uso');
			}
			const updated = await repo.updateNickname(userId, nickname);
			if (!updated) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Profilo utente non trovato');
			}
			return updated;
		},

		async deleteAccount(userId: string): Promise<void> {
			const deleted = await repo.deleteById(userId);
			if (!deleted) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Profilo utente non trovato');
			}
		},

		async checkNicknameAvailability(
			rawNickname: string,
			excludeUserId?: string
		): Promise<NicknameAvailability> {
			const trimmed = rawNickname.trim();
			const parsed = nicknameSchema.safeParse(trimmed);
			if (!parsed.success) {
				return {
					nickname: trimmed,
					available: false,
					reason: 'invalid_format'
				};
			}
			const taken = await repo.isNicknameTaken(parsed.data, excludeUserId);
			return taken
				? { nickname: parsed.data, available: false, reason: 'taken' }
				: { nickname: parsed.data, available: true };
		}
	};
}

export const userService = createUserService();
