// Registers ./loader.mjs for `node --import ./test/register.mjs --test`.
import { register } from 'node:module';

register('./loader.mjs', import.meta.url);
