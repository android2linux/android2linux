import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSuggest, plain } from "../src/lib/suggest.js";

/** @param {string} text @returns {(url: string) => Promise<string>} */
const listOf = (text) => (url) => Promise.resolve(url.includes("pt") ? text : "");

const memoryStore = () => {
  /** @type {Map<string, string>} */
  const values = new Map();
  return {
    getItem: (/** @type {string} */ key) => values.get(key) ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => {
      values.set(key, value);
    },
  };
};

/** @param {string} text */
const suggestWith = async (text) => {
  const suggest = createSuggest({ storage: memoryStore(), fetchText: listOf(text) });
  await suggest.load();
  return suggest;
};

describe("plain", () => {
  it("lowercases and removes accents", () => {
    assert.equal(plain("Não"), "nao");
    assert.equal(plain("AÇÃO"), "acao");
  });
});

describe("createSuggest", () => {
  it("offers the typed prefix and the whole word", async () => {
    const suggest = await suggestWith("casa\nboi\n");
    assert.deepEqual(suggest.suggest("cas"), ["cas", "casa", ""]);
    assert.deepEqual(suggest.suggest("casa"), ["", "casa", ""]);
  });

  it("finds a word without its accents and puts them back", async () => {
    const suggest = await suggestWith("não\nnada\n");
    assert.deepEqual(suggest.suggest("nao"), ["nao", "não", ""]);
  });

  it("shapes the suggestion like the typed word", async () => {
    const suggest = await suggestWith("não\nnada\n");
    assert.deepEqual(suggest.suggest("NAO"), ["NAO", "NÃO", ""]);
    assert.deepEqual(suggest.suggest("Nao"), ["Nao", "Não", ""]);
  });

  it("keeps an unknown word in the middle so a tap types it", async () => {
    const suggest = await suggestWith("casa\n");
    assert.deepEqual(suggest.suggest("zzy"), ["", "zzy", ""]);
  });

  it("says nothing for an empty prefix", async () => {
    const suggest = await suggestWith("casa\n");
    assert.deepEqual(suggest.suggest(""), ["", "", ""]);
  });

  it("remembers the person's own words across a store", async () => {
    const storage = memoryStore();
    const first = createSuggest({ storage, fetchText: listOf("") });
    await first.load();
    first.learn("olá");
    first.learn("olá");
    const second = createSuggest({ storage, fetchText: listOf("") });
    await second.load();
    assert.deepEqual(second.suggest("ol"), ["ol", "olá", ""]);
  });

  it("learns only words of two letters or more", async () => {
    const suggest = createSuggest({ storage: memoryStore(), fetchText: listOf("") });
    await suggest.load();
    suggest.learn("a");
    suggest.learn("123");
    assert.deepEqual(suggest.suggest("a"), ["", "a", ""]);
  });
});
