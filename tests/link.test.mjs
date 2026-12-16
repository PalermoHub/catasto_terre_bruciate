import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGINA, linkCondivisione } from '../js/link.js';

const APP = 'https://palermohub.github.io/catasto_terre_bruciate/';

test('in iframe il link parte dalla pagina PalermoHub e conserva lo stato', () => {
  const hash = '#c=G273&p=x&map=12.5/38.1/13.3';
  assert.equal(linkCondivisione(APP + hash, true), PAGINA + hash);
  assert.equal(linkCondivisione(APP, true), PAGINA);
});

test('aperta da sola il link resta quello del browser', () => {
  assert.equal(linkCondivisione(APP + '#pr=PA', false), APP + '#pr=PA');
});
