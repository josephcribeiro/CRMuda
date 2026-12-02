# CRMuda

Aplicativo estático para corrigir `3306093` para `1425432` ao lado de CRM ou CRMRJ em PDFs. A fila aceita vários PDFs, com download individual dos resultados. Os arquivos são lidos e processados na memória do navegador. O código e as bibliotecas são servidos pelo próprio site.

O app procura texto selecionável, altera os dígitos no conteúdo da página e relê o resultado para conferir o texto e o posicionamento. Se a troca não puder ser confirmada, o app não oferece uma cópia editada. PDFs digitalizados, criptografados, assinados e certas codificações de fonte podem impedir a troca. O PDF é regravado e a representação binária pode mudar.

O nome do download segue o formato `Nome do paciente - Tipo de documento.pdf` quando ambos são identificados no texto. Em caso de dúvida, o app usa o nome original com o sufixo `-corrigido`.

## Publicar no GitHub Pages

1. Envie os arquivos deste projeto para a branch `main` de um repositório. Inclua a pasta oculta `.github`.
2. Em **Settings → Pages → Build and deployment**, selecione **GitHub Actions** como origem.
3. Na aba **Actions**, abra **Publicar no GitHub Pages** e selecione **Run workflow**. Os próximos pushes na branch `main` serão publicados automaticamente.
4. Abra o endereço exibido em **Settings → Pages**.

## Rodar localmente

Com Node.js 22 e Python 3 disponíveis:

```sh
npm ci
npm run build
python3 -m http.server 8000 --directory dist
```

Abra `http://localhost:8000`.
