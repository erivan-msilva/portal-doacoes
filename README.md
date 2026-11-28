# Portal de Doações com Acesso Seguro - Protótipo (Simulação Navegador)

Protótipo educacional para bootcamp de Cybersecurity. Dados 100% fictícios. Nunca usar em produção.

## Como rodar no VS Code

1. Descompacte esta pasta em `C:\Projetos\portal-doacoes`
2. Abra no VS Code:
```powershell
cd C:\Projetos\portal-doacoes
code .
```
3. Instale e rode:
```powershell
npm install
npm run dev
```
4. Abra o link que aparecer: `http://localhost:5173/`

## Como demonstrar na banca

1. Entre como **Ana**, senha `123456`
2. Vá em **Testar Falha**, digite `2` - no MODO VULNERÁVEL dá 200 OK (vê doação do Carlos)
3. Troque para **MODO SEGURO** no topo e repita - agora dá 403 Forbidden e aparece em Logs
4. Logue como **Admin** no modo seguro para mostrar MFA `123456`

## O que está dentro

- `src/App.tsx` - App completo: login, CRUD, IDOR, RBAC, sessão, logs
- `vite.config.ts` - Vite + React + Tailwind v4
- `src/index.css` - Tailwind

## Comandos

- `npm run dev` - rodar em desenvolvimento
- `npm run build` - gerar build de produção
- `npm run preview` - pré-visualizar build
 teste