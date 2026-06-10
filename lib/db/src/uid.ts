import { customAlphabet } from 'nanoid'

const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'

export const generateExternalUid = customAlphabet(alphabet, 8)
