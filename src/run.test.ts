import {describe, it, expect, beforeEach, vi} from "vitest";
import {vol} from "memfs";
import * as core from "@actions/core";
import {getExecOutput} from "@actions/exec";
import {FileSystem} from "@wocker/core";
import {run} from "./run.js";


vi.mock("@actions/core", () => ({
    getInput: vi.fn(),
    info: vi.fn()
}));

vi.mock("@actions/exec", () => ({
    getExecOutput: vi.fn()
}));

const PKG = "@wocker/core";

const setup = (inputs: Record<string, string>, distTags: Record<string, string> | null, pkg: object) => {
    vi.mocked(core.getInput).mockImplementation((name) => inputs[name] || "");
    vi.mocked(getExecOutput).mockImplementation(async () => ({
        exitCode: distTags ? 0 : 1,
        stdout: distTags ? JSON.stringify(distTags, null, 2) + "\n" : "",
        stderr: ""
    }));
    vol.fromJSON({"package.json": JSON.stringify(pkg, null, 4) + "\n"}, process.cwd());
};

const fs = new FileSystem(process.cwd(), vol as any);

const readPkg = () => JSON.parse(vol.readFileSync(`${process.cwd()}/package.json`, "utf8") as string);

describe("run", () => {
    beforeEach(() => {
        vol.reset();
        vi.clearAllMocks();
    });

    it("requires package input", async () => {
        setup({}, {}, {});
        await expect(run(fs)).rejects.toThrow("Package name is required");
    });

    it("fails when package.json is missing", async () => {
        setup({package: PKG}, {}, {});
        vol.reset();

        await expect(run(fs)).rejects.toThrow(`File not found: ${process.cwd()}/package.json`);
    });

    it("queries dist-tags once", async () => {
        setup({package: PKG}, {latest: "1.0.0"}, {dependencies: {[PKG]: "^1.0.0"}});

        await run(fs);

        expect(getExecOutput).toHaveBeenCalledTimes(1);
        expect(getExecOutput).toHaveBeenCalledWith("npm", ["view", PKG, "dist-tags", "--json"], expect.anything());
    });

    it("uses explicit tag", async () => {
        setup({package: PKG, tag: "beta"}, {
            latest: "1.0.5",
            beta: "1.0.6-beta.2",
            next: "1.0.6-next.9"
        }, {dependencies: {[PKG]: "^1.0.6"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^1.0.6-beta.2");
    });

    it("skips when explicit tag does not exist", async () => {
        setup({package: PKG, tag: "rc"}, {
            latest: "1.0.5",
            beta: "1.0.6-beta.2"
        }, {dependencies: {[PKG]: "^1.0.6"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^1.0.6");
    });

    it("resolves tag from dist-tags when tag is omitted", async () => {
        setup({package: PKG}, {
            latest: "1.9.0",
            beta: "1.9.1-beta.0",
            gamma: "2.0.0-gamma.3"
        }, {dependencies: {[PKG]: "^2.0.0"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^2.0.0-gamma.3");
    });

    it("picks the highest matching prerelease", async () => {
        setup({package: PKG}, {
            latest: "1.0.0",
            beta: "1.1.0-beta.1",
            next: "1.1.0-beta.3"
        }, {dependencies: {[PKG]: "1.1.0"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^1.1.0-beta.3");
    });

    it("resolves tag separately for each key", async () => {
        setup({package: PKG}, {
            latest: "0.9.0",
            alpha: "0.9.1-alpha.1",
            beta: "1.0.0-beta.4"
        }, {
            peerDependencies: {[PKG]: "~0.9.1"},
            devDependencies: {[PKG]: "1.0.0"}
        });

        await run(fs);

        const pkg = readPkg();
        expect(pkg.peerDependencies[PKG]).toBe("^0.9.1-alpha.1");
        expect(pkg.devDependencies[PKG]).toBe("^1.0.0-beta.4");
    });

    it("does not touch already released dependency", async () => {
        setup({package: PKG}, {latest: "3.1.0"}, {dependencies: {[PKG]: "^3.0.0"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^3.0.0");
    });

    it("skips when no prerelease matches dependency version", async () => {
        setup({package: PKG}, {
            latest: "1.0.0",
            beta: "1.0.1-beta.0"
        }, {dependencies: {[PKG]: "^1.0.2"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^1.0.2");
    });

    it("skips when package is not in registry", async () => {
        setup({package: PKG}, null, {dependencies: {[PKG]: "^1.0.0"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^1.0.0");
    });

    it("replaces when there is no latest tag", async () => {
        setup({package: PKG}, {alpha: "0.0.1-alpha.0"}, {dependencies: {[PKG]: "0.0.1"}});

        await run(fs);

        expect(readPkg().dependencies[PKG]).toBe("^0.0.1-alpha.0");
    });

    it("sets overrides", async () => {
        setup({package: PKG, overrides: "@wocker/testing  @wocker/utils"}, {
            latest: "1.0.5",
            beta: "1.0.6-beta.2"
        }, {dependencies: {[PKG]: "^1.0.6"}, overrides: {"@wocker/utils": {other: "1.0.0"}}});

        await run(fs);

        expect(readPkg().overrides).toEqual({
            "@wocker/utils": {other: "1.0.0", [PKG]: "^1.0.6-beta.2"},
            "@wocker/testing": {[PKG]: "^1.0.6-beta.2"}
        });
    });

    it("keeps formatting", async () => {
        setup({package: PKG}, {beta: "1.0.0-beta.0"}, {});
        const source = '{\n  "name": "x",\n  "dependencies": {\n    "@wocker/core": "1.0.0"\n  }\n}\n';
        vol.fromJSON({"package.json": source}, process.cwd());

        await run(fs);

        expect(vol.readFileSync(`${process.cwd()}/package.json`, "utf8"))
            .toBe(source.replace('"1.0.0"', '"^1.0.0-beta.0"'));
    });
});
