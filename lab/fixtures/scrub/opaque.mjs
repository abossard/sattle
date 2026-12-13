import { createHmac } from 'node:crypto';

export const opaqueId = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');
