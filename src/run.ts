import * as core from "@actions/core";
import {FileSystem, Version} from "@wocker/core";
import {DEPENDENCY_KEYS} from "./env.js";
import {PackageJson} from "./makes/PackageJson.js";
import {cleanVersion} from "./utils/cleanVersion.js";
import {findTagVersion} from "./utils/findTagVersion.js";
import {npmDistTags} from "./utils/npmDistTags.js";


export const run = async (fs: FileSystem = new FileSystem(process.cwd())): Promise<void> => {
    const packageName = core.getInput("package"),
          inputTag = core.getInput("tag"),
          overrides = core.getInput("overrides").split(/\s+/).filter(Boolean);

    if(!packageName) {
        throw new Error("Package name is required");
    }

    const packageJson = PackageJson.make(fs);

    const distTags = await npmDistTags(packageName),
          latestVersion = distTags.latest || "";

    core.info(`Found dist-tags: ${JSON.stringify(distTags)}`);

    let replacedVersion = "";

    for(const key of DEPENDENCY_KEYS) {
        const raw = packageJson.get([key, packageName]);

        if(typeof raw !== "string") {
            continue;
        }

        const depVersion = cleanVersion(raw);

        if(!Version.valid(depVersion)) {
            core.info(`Version in ${key} is not a plain semver version, skipped: ${raw}`);
            continue;
        }

        if(latestVersion && Version.parse(depVersion).compare(latestVersion) <= 0) {
            continue;
        }

        const tagVersion = inputTag
            ? findTagVersion({[inputTag]: distTags[inputTag] || ""}, depVersion)
            : findTagVersion(distTags, depVersion);

        if(!tagVersion) {
            continue;
        }

        packageJson.set([key, packageName], `^${tagVersion}`);
        replacedVersion = tagVersion;
        core.info(`Version in ${key} changed ${depVersion} -> ^${tagVersion}`);
    }

    if(!replacedVersion) {
        return;
    }

    for(const override of overrides) {
        packageJson.set(["overrides", override, packageName], `^${replacedVersion}`);
        core.info(`Version in ${override} overrides set ^${replacedVersion}`);
    }

    packageJson.save();
};
