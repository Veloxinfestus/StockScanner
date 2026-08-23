# StockScanner

## Where things are

| Folder | What it is |
|--------|------------|
| **Open-Scanner/** | **Run the app here** (`StockScanner.exe`) |
| **src/** | Scanner UI + API + strategies (code) |
| **desktop/** | Electron window shell |
| **tools/** | Build / smoke-test scripts |
| **public/** | Static web assets |
| **scan-data/** | Guess history + feature logs |
| **build-temp/** | Temporary packaging output (auto-created) |

## Open the app

Double-click:

`Open-Scanner\StockScanner.exe`

## Develop / rebuild

```bash
npm install
npm run desktop          # dev
npm run desktop:build    # refresh Open-Scanner/
```
