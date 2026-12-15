import test from 'node:test';
import assert from 'node:assert/strict';
import { suggerisci, fogli, particelle } from '../js/ricerca.js';

const comune = (nome, provincia) => ({ nome, provincia });
const comuni = [
  comune('Alì', 'ME'), comune('Aci Castello', 'CT'), comune('Aci Catena', 'CT'), comune('Sant’Agata di Militello', 'ME'),
  comune('San Vito Lo Capo', 'TP'), comune('Palermo', 'PA'), comune('Palagonia', 'CT'), comune('Palazzo Adriano', 'PA'),
];
const nomi = (voci) => voci.map((v) => v.nome);

test('servono tre lettere', () => {
  assert.deepEqual(suggerisci(comuni, 'pa'), { province: [], comuni: [], altrove: [] });
});

test('accenti, apostrofi e parole interne', () => {
  assert.equal(suggerisci(comuni, 'ali').comuni[0].nome, 'Alì');
  assert.deepEqual(nomi(suggerisci(comuni, "sant'agata").comuni), ['Sant’Agata di Militello']);
  assert.deepEqual(nomi(suggerisci(comuni, 'vito').comuni), ['San Vito Lo Capo']);
  assert.deepEqual(nomi(suggerisci(comuni, 'aci').comuni), ['Aci Castello', 'Aci Catena']);
});

test('provincia e comune omonimi sono voci distinte', () => {
  const r = suggerisci(comuni, 'pal');
  assert.deepEqual(nomi(r.province), ['Palermo']);
  assert.deepEqual(nomi(r.comuni), ['Palagonia', 'Palazzo Adriano', 'Palermo']);
});

test('con la provincia scelta gli altri comuni restano, a parte', () => {
  const r = suggerisci(comuni, 'pal', 'PA');
  assert.deepEqual(nomi(r.province), []);
  assert.deepEqual(nomi(r.comuni), ['Palazzo Adriano', 'Palermo']);
  assert.deepEqual(nomi(r.altrove), ['Palagonia']);
});

const indice = { '000100': { 2: 0, 10: 0 }, '000200': { 5: 0 }, '0002A0': { 7: 0 } };

test('fogli e particelle a scalare, rispettando il filtro', () => {
  assert.deepEqual(fogli(indice), ['1', '2']);
  assert.deepEqual(particelle(indice, '2'), ['5', '7']);
  assert.deepEqual(particelle(indice, '1'), ['2', '10']);
  const soloDieci = (codice, n) => n === '10';
  assert.deepEqual(fogli(indice, soloDieci), ['1']);
  assert.deepEqual(particelle(indice, '2', soloDieci), []);
});
