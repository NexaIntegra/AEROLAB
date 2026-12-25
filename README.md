# AEROLAB • Aircraft studio

Aplicativo React + TypeScript, Vite, Three.js, React Three Fiber e Drei. O editor usa IndexedDB por navegador e origem. O serviço Python é local e de usuário único. Não há login ou sincronização em nuvem.

## Início no Mac

Use Node.js 22.14 ou mais recente com npm, Python 3.10–3.12 e internet para instalar as dependências. Extraia o ZIP, entre na pasta AerolabStudio pelo Terminal e execute `bash start.command`. O script instala os pacotes, executa o teste dos perfis, gera dist e inicia o serviço. Abra http://127.0.0.1:8765 e mantenha o Terminal aberto. Ctrl+C encerra o serviço e apaga a chave da memória.

### Instalação manual

```sh
npm install
npm test
npm run check
npm run build
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m unittest discover -s backend -v
python backend/server.py
```

No Windows, use `.venv\Scripts\activate` no cmd. Para desenvolver só a interface, use `npm run dev`. O modo integrado exige a origem exata http://127.0.0.1:8765 servida por backend/server.py após o build. Refaça o build após alterar a interface. Use apenas em máquina pessoal de confiança. Não exponha a porta ou o diretório do projeto à internet.

## Primeira sessão

1. Em Hangar, escolha Create from scratch. No painel à direita, adicione Fuselage, Wings, Engines, Tail e Gear. Clique na peça para selecioná-la. Arraste para orbitar, use a roda para zoom e Fit view para reenquadrar. Sample jet abre um exemplo opcional.
2. Use valores em metros, ângulos em graus e empuxo por motor em kN. O eixo X cresce do nariz para a cauda, Y aponta para cima e Z acompanha a envergadura. O enflechamento é da borda de ataque. O editor interpola perfis NACA de quatro dígitos com bordo fechado ou coordenadas Selig normalizadas (x y, superfície superior primeiro, bordo de fuga → nariz → bordo de fuga). Thickness multiplica as ordenadas. Edite o número e pressione Enter ou arraste o controle. Não há verificação automática de colisões ou de compatibilidade entre peças.
3. Para malhas próprias, use Import 3D model. Selecione um STL, OBJ, GLB ou GLTF. Para GLTF inclua todos os arquivos auxiliares na seleção, com nomes únicos. Prefira GLB autocontido sem Draco. OBJ carrega geometria, sem MTL. Limites de 80 MB e 400 mil triângulos. Use apenas arquivos confiáveis. A inspeção compara coordenadas coincidentes exatas, conta triângulos degenerados e arestas com uma ou mais de duas faces. Não testa auto-interseção ou orientação. A escala é uma indicação heurística. Use 0.001 para passar mm a m. O original não é alterado. O objeto importado é um conjunto com transformações globais. Os nomes de grupos ficam disponíveis para inspeção. É possível adicionar componentes paramétricos ao projeto.
4. STEP/STP e IGES/IGS exigem `python -m pip install gmsh` no ambiente virtual e bibliotecas do sistema compatíveis. Reinicie o servidor. Gmsh usa OpenCASCADE para triangular a superfície e salvar a cópia STL no projeto. O limite de entrada CAD é 50 MB. Não há edição B-rep nem inferência automática de unidades.
5. Projetos são salvos automaticamente no navegador. Reabra na mesma origem. A limpeza de dados do site apaga os projetos. Não há migração automática do protótipo antigo.

## Análises

Adicione uma asa paramétrica. Arquivos importados ficam fora dos cálculos. As entradas pré-preenchidas são exemplos editáveis. Todos os relatórios JSON e tabelas usam SI com as escalas explicitadas. A conversão imperial cobre os controles do laboratório e os indicadores de desempenho. Confira se massa, densidade, empuxo disponível e regime de voo são coerentes.

- XFOIL opcional. Instale o executável xfoil no PATH do servidor. Usa o perfil de raiz, Mach zero, Reynolds informado, varredura de −4° até 12°, passo 1°, até 160 iterações por ponto. Pontos ausentes não convergiram ou não foram gravados. Sem executável, fica indisponível.
- VLM de uma fileira com 40 ferraduras discretas e esteira reta. Biot–Savart e não penetração a 75% da corda, circulação a 25%, sustentação por Kutta–Joukowski e arrasto induzido pela esteira distante. Usa plano médio sem curvatura, envergadura projetada, torção, diedro e afilamento. Limite de 100 m/s. Desconsidere resultados em estol ou configurações extremas. Não calcula pressão superficial, compressibilidade ou arrasto viscoso. Resíduo linear baixo não garante convergência de malha.
- FEM de viga de Euler–Bernoulli com 20 elementos, dois graus de liberdade por nó, seção retangular constante, engaste na raiz e força pontual na ponta. O comprimento é metade da envergadura. E em GPa. A tensão equivalente corresponde à flexão uniaxial na fibra externa. A deformação visual é ampliada. Não calcula cascas, flambagem, torção ou a estrutura completa.
- Desempenho de jato em voo nivelado, densidade de 1,225 kg/m³, polar parabólica e alcance de Breguet com velocidade, consumo específico e L/D constantes. A velocidade de estol vem de CL máximo. Não há reservas nem variação de empuxo com a altitude. O alcance é omitido quando falta sustentação ou empuxo.
- OpenFOAM e CalculiX não foram conectados. Não existem campos CFD fabricados. Nenhum resultado constitui validação experimental, certificação ou autorização para voo.

## Settings → AI integration

O único adaptador atual é Meshy. Use sua chave em Settings, teste a conexão e remova ou substitua a chave quando quiser. A chave passa pelo campo de senha e pela requisição local, nunca pelo código de produção, IndexedDB ou repositório. O Python a mantém em memória durante a sessão, compartilhada por abas locais. Não use em computador compartilhado. A consulta de saldo testa a autenticação. Gerar pode consumir créditos. Em Generate with AI escolha texto OU imagem PNG/JPEG de até 8 MB. A imagem tem prioridade. Após confirmação, a solicitação vai à Meshy. Mantenha a tela aberta para acompanhar o processamento. Se sair antes da conclusão, verifique a conta antes de repetir. O resultado é uma malha GLB para inspeção. O adaptador fica em backend/meshy.py.

Documentação do provedor: https://docs.meshy.ai/en/api/v2/text-to-3d e https://docs.meshy.ai/en/api/image-to-3d

## GitHub Pages

Crie o repositório quando desejar. Inclua o conteúdo desta pasta na raiz, inclusive .github/workflows/pages.yml. Após instalar dependências, versionar package-lock.json ajuda a reproduzir o build. Em Settings → Pages selecione GitHub Actions. Execute manualmente Actions → Deploy AEROLAB manually → Run workflow. O workflow também roda em pushes para main. Vite usa caminhos relativos e navegação por estado. Somente dist é publicado. Nunca adicione chaves ao código ou a variáveis VITE_*.

Pages hospeda o editor, as importações de malhas e a persistência no navegador. Python, CAD, cálculos e IA exigem a edição local. Hospedar esses serviços para terceiros requer outro backend com autenticação, isolamento e quotas.

## Verificação deste pacote

Foram testados perfis, interpolação DAT, cálculos, rejeição de parâmetros e rotas em memória. Sem teste completo de navegador, build npm, importadores gráficos, Gmsh, XFOIL ou API externa nesta máquina. Para testar a interface, crie um projeto vazio, edite e reabra, importe uma malha conhecida, confira as dimensões e execute os testes numéricos. A referência retangular de span 10 m, corda 1 m, taper 1, ângulo 5°, 50 m/s e demais ângulos zerados produz CL ≈ 0,426 e CDi ≈ 0,00586 com 40 painéis. É um teste de regressão.
