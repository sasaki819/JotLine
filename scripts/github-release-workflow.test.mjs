/**
 * @file github-release-workflow.test.mjs
 * @description GitHub Actions リリースワークフロー（.github/workflows/release.yml）の構成・セキュリティ・実行スクリプト検証テスト（Vitest）。
 */

import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile, mkdir, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORKFLOW_PATH = path.join(ROOT, ".github/workflows/release.yml");

/**
 * ワークフローファイル内の指定ステップ名に続くブロック（`run: |`）を取り出します。
 */
function extractRunBlock(yamlText, stepName) {
	const lines = yamlText.split(/\r?\n/);
	const stepIdx = lines.findIndex((line) => line.trim() === `- name: ${stepName}`);
	expect(stepIdx).toBeGreaterThan(-1);

	let runIdx = -1;
	for (let i = stepIdx + 1; i < lines.length; i++) {
		if (/^\s*-\s+name:/.test(lines[i])) break;
		if (/^\s*run:\s*\|\s*$/.test(lines[i])) {
			runIdx = i;
			break;
		}
	}
	expect(runIdx).toBeGreaterThan(-1);

	const blockLines = [];
	const runIndent = lines[runIdx].match(/^(\s*)/)[1].length;
	for (let i = runIdx + 1; i < lines.length; i++) {
		const line = lines[i];
		if (line.trim() === "") {
			blockLines.push("");
			continue;
		}
		const indent = line.match(/^(\s*)/)[1].length;
		if (indent <= runIndent) break;
		blockLines.push(line);
	}
	const minIndent = Math.min(
		...blockLines.filter((l) => l.trim().length > 0).map((l) => l.match(/^(\s*)/)[1].length)
	);
	return blockLines.map((l) => l.slice(minIndent)).join("\n").trim();
}

describe(".github/workflows/release.yml", () => {
	it("configures tag push triggers, workflow_dispatch, least-privilege permissions, and concurrency", async () => {
		const yaml = await readFile(WORKFLOW_PATH, "utf-8");

		// Triggers (GitHub Actions glob syntax: '+' means one-or-more of preceding char)
		const tagsMatch = yaml.match(/\n\s+tags:\r?\n((?:\s+-\s+[^\r\n]+\r?\n?)+)/);
		expect(tagsMatch).not.toBeNull();
		const tagPatterns = tagsMatch[1]
			.trim()
			.split(/\r?\n/)
			.map((line) => line.replace(/^\s*-\s*/, "").trim().replace(/^["']|["']$/g, ""));
		expect(tagPatterns).toEqual(["v[0-9]+.[0-9]+.[0-9]+"]);
		for (const pattern of tagPatterns) {
			// '*+' is rejected by GitHub Actions as an invalid filter pattern
			expect(pattern).not.toContain("*+");
		}
		expect(yaml).toContain("  workflow_dispatch:");
		expect(yaml).toContain("      tag:");

		// Concurrency
		expect(yaml).toContain("concurrency:");
		expect(yaml).toContain("cancel-in-progress: false");

		// Split jobs with least privilege
		expect(yaml).toMatch(/verify_and_build:[\s\S]*?permissions:\s*\n\s*contents:\s*read/);
		expect(yaml).toMatch(/release:[\s\S]*?needs:\s*verify_and_build[\s\S]*?permissions:\s*\n\s*contents:\s*write/);

		// Checkout exact resolved tag ref and Node 24
		expect(yaml).toContain("uses: actions/checkout@v4");
		expect(yaml).toContain("ref: refs/tags/${{ steps.tag.outputs.tag }}");
		expect(yaml).toContain('node-version: "24"');

		// Verification and build steps run before publishing
		const checkPos = yaml.indexOf('node scripts/release.mjs check "$RELEASE_TAG"');
		const testPos = yaml.indexOf("run: npm test");
		const lintPos = yaml.indexOf("run: npx tsc --noEmit");
		const buildPos = yaml.indexOf("run: npm run build");
		const releasePos = yaml.indexOf('gh release create "$RELEASE_TAG"');
		expect(checkPos).toBeGreaterThan(-1);
		expect(testPos).toBeGreaterThan(checkPos);
		expect(lintPos).toBeGreaterThan(testPos);
		expect(buildPos).toBeGreaterThan(lintPos);
		expect(releasePos).toBeGreaterThan(buildPos);

		// Assets and flags for gh release create
		expect(yaml).toContain("release-assets/main.js");
		expect(yaml).toContain("release-assets/manifest.json");
		expect(yaml).toContain('--repo "$GITHUB_REPOSITORY"');
		expect(yaml).toContain('--title "JotLine $RELEASE_TAG"');
		expect(yaml).toContain("--notes-file release-notes/release-notes.md");
		expect(yaml).toContain("--verify-tag");
	});

	it("never interpolates untrusted GitHub expressions directly inside run shell commands", async () => {
		const yaml = await readFile(WORKFLOW_PATH, "utf-8");
		const lines = yaml.split(/\r?\n/);
		let inRunBlock = false;
		let runIndent = 0;

		for (const line of lines) {
			const trimmed = line.trim();
			if (/^run:/.test(trimmed)) {
				expect(trimmed).not.toMatch(/\$\{\{\s*(inputs\.|github\.ref_name|github\.event\.)/);
				if (trimmed === "run: |") {
					inRunBlock = true;
					runIndent = line.match(/^(\s*)/)[1].length;
				}
				continue;
			}
			if (inRunBlock) {
				if (trimmed === "") continue;
				const indent = line.match(/^(\s*)/)[1].length;
				if (indent <= runIndent) {
					inRunBlock = false;
				} else {
					expect(line).not.toMatch(/\$\{\{\s*(inputs\.|github\.ref_name|github\.event\.)/);
				}
			}
		}
	});

	it("validates version tags strictly in the Resolve and validate version tag step (including rejecting newlines)", async () => {
		const yaml = await readFile(WORKFLOW_PATH, "utf-8");
		const script = extractRunBlock(yaml, "Resolve and validate version tag");
		const tempDir = await mkdtemp(path.join(tmpdir(), "jotline-gh-tag-test-"));

		try {
			const outputFile = path.join(tempDir, "github_output");

			// push event with valid tag
			await writeFile(outputFile, "", "utf-8");
			execFileSync("bash", ["-e", "-c", script], {
				env: {
					...process.env,
					EVENT_NAME: "push",
					REF_NAME: "v1.2.3",
					INPUT_TAG: "",
					GITHUB_OUTPUT: outputFile,
				},
			});
			expect(await readFile(outputFile, "utf-8")).toBe("tag=v1.2.3\n");

			// workflow_dispatch event with valid tag
			await writeFile(outputFile, "", "utf-8");
			execFileSync("bash", ["-e", "-c", script], {
				env: {
					...process.env,
					EVENT_NAME: "workflow_dispatch",
					REF_NAME: "main",
					INPUT_TAG: "v1.0.0",
					GITHUB_OUTPUT: outputFile,
				},
			});
			expect(await readFile(outputFile, "utf-8")).toBe("tag=v1.0.0\n");

			// Invalid tags including prerelease, malformed, and newline injection must fail
			for (const badTag of ["1.0.0", "v1.0", "v1.0.0-beta.1", "v1.0.0+meta", "v1.0.0\nevil=1", " v1.0.0 "]) {
				await writeFile(outputFile, "", "utf-8");
				expect(() =>
					execFileSync("bash", ["-e", "-c", script], {
						env: {
							...process.env,
							EVENT_NAME: "workflow_dispatch",
							REF_NAME: "main",
							INPUT_TAG: badTag,
							GITHUB_OUTPUT: outputFile,
						},
						stdio: "pipe",
					})
				).toThrow();
				expect(await readFile(outputFile, "utf-8")).toBe("");
			}
		} finally {
			await rm(tempDir, { recursive: true, force: true });
		}
	});

	it("extracts release notes and verifies release assets in the Prepare release notes step", async () => {
		const yaml = await readFile(WORKFLOW_PATH, "utf-8");
		const script = extractRunBlock(yaml, "Prepare release notes and verify assets");
		const tempDir = await mkdtemp(path.join(tmpdir(), "jotline-gh-notes-test-"));
		const runnerTemp = path.join(tempDir, "runner-temp");

		try {
			await mkdir(path.join(tempDir, "scripts"), { recursive: true });
			await mkdir(runnerTemp, { recursive: true });
			await copyFile(path.join(ROOT, "scripts/release-lib.mjs"), path.join(tempDir, "scripts/release-lib.mjs"));
			await writeFile(path.join(tempDir, "manifest.json"), JSON.stringify({ version: "1.0.0" }), "utf-8");
			await writeFile(path.join(tempDir, "package.json"), JSON.stringify({ version: "1.0.0" }), "utf-8");
			await writeFile(
				path.join(tempDir, "CHANGELOG.md"),
				"# Changelog\n\n## [1.0.0] - 2026-10-22\n\n### Added\n- Initial release\n",
				"utf-8"
			);
			await writeFile(path.join(tempDir, "main.js"), "// built bundle\n", "utf-8");

			// Success case
			execFileSync("bash", ["-e", "-c", script], {
				cwd: tempDir,
				env: { ...process.env, RELEASE_TAG: "v1.0.0", RUNNER_TEMP: runnerTemp },
			});
			const notes = await readFile(path.join(runnerTemp, "release-notes.md"), "utf-8");
			expect(notes).toBe("### Added\n- Initial release\n");

			// Failure case: version mismatch
			expect(() =>
				execFileSync("bash", ["-e", "-c", script], {
					cwd: tempDir,
					env: { ...process.env, RELEASE_TAG: "v9.9.9", RUNNER_TEMP: runnerTemp },
					stdio: "pipe",
				})
			).toThrow();

			// Failure case: missing main.js asset
			await rm(path.join(tempDir, "main.js"));
			expect(() =>
				execFileSync("bash", ["-e", "-c", script], {
					cwd: tempDir,
					env: { ...process.env, RELEASE_TAG: "v1.0.0", RUNNER_TEMP: runnerTemp },
					stdio: "pipe",
				})
			).toThrow();
		} finally {
			await rm(tempDir, { recursive: true, force: true });
		}
	});
});
