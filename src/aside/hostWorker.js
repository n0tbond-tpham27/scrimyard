// The worker of a player who runs an online match for others: worker.js, and what sends the match to them. A file of its own, because nobody else needs it.
import { HostLink } from '../net/hostLink.js';
import { Engine } from './engine.js';
import './worker.js';
Engine.Host = HostLink;
