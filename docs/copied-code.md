# Copied code

`npx swr-catalyst add` copies the functions you pick, and the files they import, as TypeScript. The code is then part of your project: change it freely. It still needs `react` and `swr`.

```bash
npx swr-catalyst@latest add                         # menu, everything selected
npx swr-catalyst@latest add mutateByGroup useCache  # only these and what they use
npx swr-catalyst@latest update                      # files you didn't edit
npx swr-catalyst@latest status                      # exit code 1 if any file is outdated, missing or not from swr-catalyst
```

Always use `@latest`, or `npx` may run an older copy already installed.

| Option | Effect |
| :--- | :--- |
| `--dir <path>` | Destination. Default: `src/lib/swr-catalyst`, or `lib/swr-catalyst` without `src/` |
| `--force` | Overwrites edited files too, or only the ones you name |
| `--dry-run` | Shows what would change, without writing |

## How updates work

Each copied file starts with its version and a hash of its content, so `update` can tell your edits from an outdated file. It replaces only files you didn't edit, and shows the command to update the others. Nothing is deleted.

- Formatting changes, such as spaces, semicolons and quotes, don't count as edits. In files copied by 1.0.0 that includes spaces **inside strings**: commit before the first `update`.
- The CLI stops if the files came from a newer version than its own.
- Files are written only to the destination folder, unless something in it is a symbolic link: the CLI follows links.

## Requirements

- TypeScript with `lib` ES2019 or later.
- `moduleResolution: "bundler"`. In an ES module project with `nodenext`, use the package: the copied imports have no extensions.
