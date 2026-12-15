# petmakris.github.io

The built pages of <https://petmakris.github.io>. GitHub Pages serves `main` as it is: no build, no Jekyll (`.nojekyll` is deliberate).

| Path | What |
|---|---|
| `/` | The home page, which lists the projects |
| `/me/` | The page behind the QR code on the business card |
| `/ecole/` | Les jeux de l'école: one app for learning French, with games, picture books and scenes to act, Greek help and recorded voices |
| `/french/`, `/english/`, `/cartes/` | The older picture books, play deck and evening cards. `/ecole/` replaces them |
| `/frequence/` | Fréquence: the 10,000 most frequent words in four languages, as a game. Its sources are in this folder: `cd frequence && make game` writes `frequence/index.html` |
| `/transactions/` | Transaction playground: Spring transactions, proxies and connection pools as a game with sequence diagrams |
| `/dictate/`, `/pan-zoom/` | Pages of tools, copied here by their releases |

Every page keeps its state in the browser of the device that reads it. Nothing is stored on a server.
