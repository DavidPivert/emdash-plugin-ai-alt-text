import { afterEach, describe, expect, it } from "vitest";

import { createPluginRuntimeTestHost, type PluginRuntimeTestHost } from "@emdash-cms/plugin-test";

import { languageName } from "../src/claude";

// Regional tags the old text field accepted; a saved one must still be a choice.
const REGIONAL = ["en-GB", "en-US", "en-AU", "pt-BR", "pt-PT", "zh-CN", "zh-TW", "es-MX", "fr-CA"];

let host: PluginRuntimeTestHost | undefined;

afterEach(async () => {
	await host?.dispose();
	host = undefined;
});

type Option = { value: string; label: string };

async function languageField(): Promise<{ type: string; default?: string; options: Option[] }> {
	host = await createPluginRuntimeTestHost();
	return host.manifest.admin.settingsSchema?.mediaLanguage as never;
}

describe("media library language setting", () => {
	it("is a list that starts with the site language, then languages by name", async () => {
		const field = await languageField();
		expect(field.type).toBe("select");
		expect(field.default).toBeUndefined();
		const values = field.options.map((option) => option.value);
		expect(field.options[0]).toEqual({ value: "", label: "Site language" });
		const rest = field.options.slice(1).map((option) => option.label);
		expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, "en")));
		expect(new Set(values).size).toBe(values.length);
		expect(values).toEqual(expect.arrayContaining(["en", "fr", "de", "es", "ja", "zh"]));
	});

	it("names each language as Claude is told it, and each regional tag after its language", async () => {
		const field = await languageField();
		const names = new Intl.DisplayNames(["en"], { type: "language" });
		for (const { value, label } of field.options.slice(1)) {
			const [language, region] = value.split("-");
			if (!region) expect(label).toBe(languageName(value));
			else {
				expect(Intl.getCanonicalLocales(value)).toEqual([value]);
				expect(label).toMatch(new RegExp(`^${names.of(language ?? "")} \\(.+, ${value}\\)$`));
			}
		}
	});

	it("keeps common regional tags saved in the old text field", async () => {
		const values = (await languageField()).options.map((option) => option.value);
		expect(values).toEqual(expect.arrayContaining(REGIONAL));
	});

	it("saves a listed language, falls back to the site language when empty and refuses anything else", async () => {
		host = await createPluginRuntimeTestHost();
		expect(await host.actions.plugin.updateSettings({ mediaLanguage: "fr" })).toMatchObject({ success: true });
		expect(await host.inspect.setting("mediaLanguage")).toBe("fr");
		expect(await host.actions.plugin.updateSettings({ mediaLanguage: "en-GB" })).toMatchObject({ success: true });
		expect(await host.inspect.setting("mediaLanguage")).toBe("en-GB");
		expect(await host.actions.plugin.updateSettings({ mediaLanguage: "" })).toMatchObject({ success: true });
		expect(await host.inspect.setting("mediaLanguage")).toBe("");
		expect(await host.actions.plugin.updateSettings({ mediaLanguage: "Klingon" })).toMatchObject({ success: false });
		expect(await host.inspect.setting("mediaLanguage")).toBe("");
	});
});
