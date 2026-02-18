# kearisp/npm-setup-deps-action

[![Version](https://img.shields.io/badge/version-0.0.9-orange.svg)](https://github.com/kearisp/npm-version-action)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)


```yaml
steps:
  - name: Setup setup package version
    uses: kearisp/npm-setup-deps-action@v0
    with:
        package: "@kearisp/cli"
```

#### Inputs

| Input       | Required | Description                                                                                                                       |
|-------------|----------|-----------------------------------------------------------------------------------------------------------------------------------|
| `package`   | yes      | Dependency to switch to its prerelease version.                                                                                   |
| `tag`       | no       | npm dist-tag of the prerelease. If omitted, it is resolved for each dependency key from the package's dist-tags: the highest prerelease whose version starts with the dependency version is used. |
| `overrides` | no       | Space-separated packages whose `overrides.<package>.<dependency>` get the same prerelease version.                                |

The dependency is replaced only when its version in `package.json` is greater than the published `latest`
and the tagged prerelease starts with that version.

#### Example of changes:

- **Before** changing `package.json` content:
  ```json
  {
      "dependencies": {
          "@kearisp/cli": "^1.0.0"
      }
  }
  ```
- **After** action process:
  ```json
  {
     "dependencies": {
         "@kearisp/cli": "^1.0.0-beta.0"
     }
  }
  ```

