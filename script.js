/* =====================================================================
   Atlas — Explorador de Países
   JavaScript puro (ES6+): fetch API, async/await, manipulação do DOM
   API: REST Countries v3.1  (https://restcountries.com)
   ===================================================================== */

"use strict";

/* ---------- Configuração ---------- */
const API = "https://restcountries.com/v3.1";
// Campos pedidos à API (o endpoint /all exige o parâmetro "fields", até 10).
const FIELDS = "name,flags,population,region,subregion,capital,cca3,languages,currencies,translations";
const PAGE_SIZE = 12; // quantos cartões mostrar por vez (paginação no cliente)

/* ---------- Referências do DOM ---------- */
const form        = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const regionSelect= document.getElementById("region-select");
const resetBtn    = document.getElementById("reset-btn");
const resultsEl   = document.getElementById("results");
const loaderEl    = document.getElementById("loader");
const messageEl   = document.getElementById("message");
const statusEl    = document.getElementById("status-line");
const loadMoreBtn = document.getElementById("load-more");
const themeToggle = document.getElementById("theme-toggle");

/* ---------- Estado da aplicação ---------- */
let allLoaded = [];   // lista completa do resultado atual
let shown = 0;        // quantos já foram renderizados
let masterList = [];  // cache de todos os países (para busca por nome no cliente)

/* Formatador de números no padrão brasileiro */
const nf = new Intl.NumberFormat("pt-BR");

/* Normaliza texto: minúsculas e sem acentos (para comparar nomes) */
function normalize(str) {
  return (str || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/* Verifica se um país combina com o termo digitado, considerando
   nome em inglês (comum/oficial) e a tradução em português */
function matchesName(country, term) {
  const q = normalize(term);
  if (!q) return false;
  return [
    country?.name?.common,
    country?.name?.official,
    country?.translations?.por?.common,
    country?.translations?.por?.official,
  ].some((value) => normalize(value).includes(q));
}

/* =====================================================================
   Funções utilitárias de interface
   ===================================================================== */
function showLoader(show) {
  loaderEl.hidden = !show;
}

function showMessage(html) {
  messageEl.innerHTML = html;
  messageEl.hidden = false;
}

function clearMessage() {
  messageEl.hidden = true;
  messageEl.innerHTML = "";
}

function setStatus(text) {
  statusEl.textContent = text;
}

/* =====================================================================
   Acesso à API (com tratamento de erros)
   ===================================================================== */
async function fetchCountries(url) {
  // Simulação de API usando o arquivo local countries_v3.json
  // Isso garante que o projeto funcione sem depender de uma API externa instável
  // ou que agora exige chaves de API.
  
  if (!window._countriesCache) {
    const response = await fetch("countries_v3.json");
    if (!response.ok) {
      throw new Error("Falha ao carregar dados locais");
    }
    window._countriesCache = await response.json();
  }

  let data = window._countriesCache;

  // Simular os endpoints da API v3.1
  if (url.includes("/all")) {
    return data;
  } else if (url.includes("/name/")) {
    const term = decodeURIComponent(url.split("/name/")[1].split("?")[0]);
    const filtered = data.filter(c => matchesName(c, term));
    if (filtered.length === 0) {
      const err = new Error("not-found");
      err.code = "not-found";
      throw err;
    }
    return filtered;
  } else if (url.includes("/region/")) {
    const region = decodeURIComponent(url.split("/region/")[1].split("?")[0]);
    const filtered = data.filter(c => c.region.toLowerCase() === region.toLowerCase());
    return filtered;
  }

  return data;
}

/* =====================================================================
   Renderização dos cartões
   ===================================================================== */
function countryCard(country, index) {
  const li = document.createElement("li");

  const name    = country?.name?.common ?? "Desconhecido";
  const flagPng = country?.flags?.png || "";
  const flagSvg = country?.flags?.svg || "";
  const flagSrc = flagPng || flagSvg;
  const flagAlt = `Bandeira de ${name}`;
  const capital = Array.isArray(country.capital) && country.capital.length
    ? country.capital.join(", ")
    : "—";
  const pop     = typeof country.population === "number"
    ? nf.format(country.population)
    : "—";
  const region  = country?.region || "—";

  li.className = "card";
  li.tabIndex = 0;
  li.setAttribute("role", "button");
  li.setAttribute("aria-label", `Ver detalhes de ${name}`);
  // animação escalonada de entrada
  li.style.animationDelay = `${(index % PAGE_SIZE) * 55}ms`;

  li.innerHTML = `
    <img class="card__flag" src="${flagSrc}" alt="${flagAlt}" loading="lazy" />
    <div class="card__body">
      <h3 class="card__name">${name}</h3>
      <p class="card__meta"><b>Capital:</b> ${capital}</p>
      <p class="card__meta"><b>População:</b> ${pop}</p>
      <span class="card__region">${region}</span>
    </div>
  `;

  // Abrir modal de detalhes (clique ou Enter/Espaço)
  li.addEventListener("click", () => openModal(country));
  li.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openModal(country);
    }
  });

  // Resiliencia da bandeira: se o PNG falhar, tenta a versao SVG; se ambos
  // falharem, mostra um espaco limpo no lugar da imagem quebrada.
  const flagImg = li.querySelector(".card__flag");
  flagImg.addEventListener("error", () => {
    if (flagSvg && flagImg.getAttribute("src") !== flagSvg) {
      flagImg.setAttribute("src", flagSvg);
    } else {
      flagImg.outerHTML =
        '<div class="card__flag card__flag--empty"><span>Bandeira indisponivel</span></div>';
    }
  });

  return li;
}

/* Renderiza o próximo "pedaço" da lista (paginação no cliente) */
function renderNextPage() {
  const slice = allLoaded.slice(shown, shown + PAGE_SIZE);
  const fragment = document.createDocumentFragment();

  slice.forEach((country, i) => {
    fragment.appendChild(countryCard(country, shown + i));
  });

  resultsEl.appendChild(fragment);
  shown += slice.length;

  // Mostra ou esconde o botão "carregar mais"
  loadMoreBtn.hidden = shown >= allLoaded.length;
  setStatus(`Exibindo ${shown} de ${allLoaded.length} país(es).`);
}

/* Reinicia a grade com uma nova lista de resultados */
function displayResults(list) {
  resultsEl.innerHTML = "";
  shown = 0;

  // Ordena alfabeticamente pelo nome comum
  allLoaded = list.sort((a, b) =>
    (a?.name?.common ?? "").localeCompare(b?.name?.common ?? "")
  );

  renderNextPage();
}

/* =====================================================================
   Fluxos de busca
   ===================================================================== */
async function loadInitial() {
  clearMessage();
  showLoader(true);
  loadMoreBtn.hidden = true;
  setStatus("Carregando lista de países…");

  try {
    const data = await fetchCountries(`${API}/all?fields=${FIELDS}`);
    masterList = data;          // guarda a lista completa para a busca por nome
    displayResults(data);
  } catch (err) {
    handleError(err);
  } finally {
    showLoader(false);
  }
}

async function runSearch(term, region) {
  clearMessage();
  showLoader(true);
  resultsEl.innerHTML = "";
  loadMoreBtn.hidden = true;

  // Nada preenchido: volta para a lista completa
  if (!term && !region) {
    showLoader(false);
    return loadInitial();
  }

  try {
    let data = [];

    if (term) {
      setStatus(`Buscando por "${term}"…`);

      // 1) Tenta a busca diretamente na API (nomes em inglês)
      try {
        data = await fetchCountries(
          `${API}/name/${encodeURIComponent(term)}?fields=${FIELDS}`
        );
      } catch (apiErr) {
        data = []; // não encontrado/erro -> tenta o fallback abaixo
      }

      // 2) Fallback no cliente: filtra a lista completa aceitando
      //    português, acentos e busca parcial (ex.: "Brasil", "bra")
      if (data.length === 0) {
        if (masterList.length === 0) {
          masterList = await fetchCountries(`${API}/all?fields=${FIELDS}`);
        }
        data = masterList.filter((c) => matchesName(c, term));
      }

      // Se também houver região selecionada, filtra por ela
      if (region) {
        data = data.filter(
          (c) => (c.region || "").toLowerCase() === region.toLowerCase()
        );
      }
    } else {
      // Apenas região: consulta o endpoint de região VIA API
      setStatus("Carregando países da região…");
      data = await fetchCountries(
        `${API}/region/${encodeURIComponent(region)}?fields=${FIELDS}`
      );
    }

    if (!data || data.length === 0) {
      throw Object.assign(new Error("empty"), { code: "empty" });
    }

    displayResults(data);
  } catch (err) {
    handleError(err, { term, region });
  } finally {
    showLoader(false);
  }
}

/* =====================================================================
   Tratamento de erros amigável
   ===================================================================== */
function handleError(err, ctx = {}) {
  resultsEl.innerHTML = "";
  loadMoreBtn.hidden = true;
  setStatus("");

  let html;
  switch (err.code) {
    case "not-found":
    case "empty":
      html = `<strong>Nenhum país encontrado.</strong><br>
              Não há resultados para
              ${ctx.term ? `“${ctx.term}”` : "essa consulta"}.
              Tente outro nome ou região.`;
      break;
    case "http":
      html = `<strong>Ops! O servidor respondeu com erro.</strong><br>
              Tente novamente em alguns instantes.`;
      break;
    default:
      // Falha de rede / fetch rejeitado
      html = `<strong>Não foi possível conectar.</strong><br>
              Verifique sua conexão com a internet e tente novamente.`;
  }
  showMessage(html);
}

/* =====================================================================
   Modal de detalhes
   ===================================================================== */
const modal = document.getElementById("modal");
const modalBody = document.getElementById("modal-body");

function openModal(country) {
  const name     = country?.name?.common ?? "Desconhecido";
  const official = country?.name?.official ?? "";
  const flag     = country?.flags?.svg || country?.flags?.png || "";
  const flagAlt  = country?.flags?.alt || `Bandeira de ${name}`;
  const capital  = (country.capital || []).join(", ") || "—";
  const pop      = typeof country.population === "number" ? nf.format(country.population) : "—";
  const region   = country?.region || "—";
  const sub      = country?.subregion || "—";
  const langs    = country.languages ? Object.values(country.languages).join(", ") : "—";
  const currs    = country.currencies
    ? Object.values(country.currencies).map((c) => `${c.name} (${c.symbol || "?"})`).join(", ")
    : "—";
  const namePt   = country?.translations?.por?.common || "—";

  modalBody.innerHTML = `
    <img class="modal__flag" src="${flag}" alt="${flagAlt}" />
    <div class="modal__content">
      <h2>${name}</h2>
      <p class="modal__official">${official}</p>
      <ul class="detail-list">
        <li><span>Nome (PT)</span>${namePt}</li>
        <li><span>Capital</span>${capital}</li>
        <li><span>População</span>${pop}</li>
        <li><span>Região</span>${region}</li>
        <li><span>Sub-região</span>${sub}</li>
        <li><span>Idiomas</span>${langs}</li>
        <li><span>Moedas</span>${currs}</li>
        <li><span>Código</span>${country.cca3 || "—"}</li>
      </ul>
    </div>
  `;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = "";
}

modal.addEventListener("click", (e) => {
  if (e.target.hasAttribute("data-close")) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.hidden) closeModal();
});

/* =====================================================================
   Tema claro / escuro (persistência em memória + preferência do sistema)
   ===================================================================== */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeToggle.querySelector(".theme-toggle__icon").textContent =
    theme === "dark" ? "☀" : "☾";
}

let currentTheme =
  window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
applyTheme(currentTheme);

themeToggle.addEventListener("click", () => {
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  applyTheme(currentTheme);
});

/* =====================================================================
   Eventos do formulário
   ===================================================================== */
form.addEventListener("submit", (e) => {
  e.preventDefault(); // sem recarregar a página
  const term = searchInput.value.trim();
  const region = regionSelect.value;
  runSearch(term, region);
});

resetBtn.addEventListener("click", () => {
  searchInput.value = "";
  regionSelect.value = "";
  loadInitial();
});

loadMoreBtn.addEventListener("click", renderNextPage);

/* =====================================================================
   Inicialização — carrega dados automaticamente ao abrir a página
   ===================================================================== */
loadInitial();
