# Publicacao No GitHub

Checklist rapido para publicar este repositório no GitHub.

## 1. Conferir o que vai entrar

```bash
git status
git add .
git status
```

## 2. Criar o primeiro commit

```bash
git commit -m "chore: initial ciclo-plus platform import"
```

## 3. Criar o repositório no GitHub

Crie um repositório vazio, sem README e sem `.gitignore`, por exemplo:

- `ciclo-plus`

## 4. Ligar o remote

HTTPS:

```bash
git remote add origin https://github.com/SEU_USUARIO/ciclo-plus.git
```

SSH:

```bash
git remote add origin git@github.com:SEU_USUARIO/ciclo-plus.git
```

## 5. Publicar a branch atual

```bash
git push -u origin master
```

## 6. Verificacoes finais

- confirmar que `.env`, `.env.production` e `node_modules` nao foram enviados
- confirmar que `.env.production.example` foi enviado
- confirmar que `docs/`, `infra/`, `apps/` e `packages/` apareceram normalmente
