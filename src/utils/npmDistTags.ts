import {getExecOutput} from "@actions/exec";


export const npmDistTags = async (packageName: string): Promise<Record<string, string>> => {
    try {
        const {exitCode, stdout} = await getExecOutput("npm", ["view", packageName, "dist-tags", "--json"], {
            silent: true,
            ignoreReturnCode: true
        });

        return exitCode === 0 && stdout.trim() ? JSON.parse(stdout) : {};
    }
    catch {
        return {};
    }
};
