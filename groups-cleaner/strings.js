// Interface text. English is the default; Portuguese is used when the browser is in Portuguese.
(() => {
  const STRINGS = {
    en: {
      search: "Search by name...",
      selectVisible: "Select visible",
      deselectAll: "Deselect all",
      reload: "Reload",
      stop: "Stop",
      close: "Close",
      nothingFound: "Nothing found.",
      count: "{0} {1} · {2} selected",
      loading: "Loading...",
      loadingN: "Loading... {0}",
      loadingImages: "Loading images...",
      notLoggedIn: "You need to be logged in to Roblox.",
      httpError: "Error {0} from {1}",
      done: "Done!",
      stopped: "Stopped.",
      removedN: "{0} removed",
      failedN: ", {0} failed (try again)",
      statusRemoved: "removed",
      statusError: "error",

      favTitle: "My favorite games",
      favFab: "★ Favorites",
      favNoun: "favorites",
      favRemove: "Remove selected",
      favEmpty: "You have no favorite games.",
      favConfirm: "Remove {0} game(s) from your favorites?",
      favNoName: "(no name)",

      friTitle: "My friends",
      friFab: "👥 Friends",
      friNoun: "friends",
      friRemove: "Unfriend selected",
      friEmpty: "Your friends list is empty.",
      friConfirm: "Unfriend {0} person(s)? To undo it, you'll need to send a new friend request.",
      friUser: "User {0}",

      grpTitle: "My groups",
      grpFab: "🏠 Groups",
      grpNoun: "groups",
      grpRemove: "Leave selected",
      grpEmpty: "You're not in any group.",
      grpConfirm: "Leave {0} group(s)? To come back you'll have to join again (some groups require approval).",
      grpMembers: "{0} members",
      grpOwner: "you're the owner",

      folTitle: "People I follow",
      folFab: "Following",
      folNoun: "following",
      folRemove: "Unfollow selected",
      folEmpty: "You're not following anyone.",
      folConfirm: "Unfollow {0} person(s)?",
    },
    pt: {
      search: "Buscar pelo nome...",
      selectVisible: "Marcar visíveis",
      deselectAll: "Desmarcar todos",
      reload: "Recarregar",
      stop: "Parar",
      close: "Fechar",
      nothingFound: "Nada encontrado.",
      count: "{0} {1} · {2} selecionados",
      loading: "Carregando...",
      loadingN: "Carregando... {0}",
      loadingImages: "Carregando imagens...",
      notLoggedIn: "Você precisa estar logado no Roblox.",
      httpError: "Erro {0} em {1}",
      done: "Pronto!",
      stopped: "Parado.",
      removedN: "{0} removido(s)",
      failedN: ", {0} com erro (tente de novo)",
      statusRemoved: "removido",
      statusError: "erro",

      favTitle: "Meus jogos favoritos",
      favFab: "★ Favoritos",
      favNoun: "favoritos",
      favRemove: "Remover selecionados",
      favEmpty: "Você não tem jogos favoritos.",
      favConfirm: "Remover {0} jogo(s) dos seus favoritos?",
      favNoName: "(sem nome)",

      friTitle: "Meus amigos",
      friFab: "👥 Amigos",
      friNoun: "amigos",
      friRemove: "Desfazer amizade",
      friEmpty: "Você não tem amigos na lista.",
      friConfirm: "Desfazer amizade com {0} pessoa(s)? Para voltar, vai ser preciso mandar um novo pedido.",
      friUser: "Usuário {0}",

      grpTitle: "Meus grupos",
      grpFab: "🏠 Grupos",
      grpNoun: "grupos",
      grpRemove: "Sair dos selecionados",
      grpEmpty: "Você não está em nenhum grupo.",
      grpConfirm: "Sair de {0} grupo(s)? Para voltar, vai ser preciso entrar de novo (alguns grupos exigem aprovação).",
      grpMembers: "{0} membros",
      grpOwner: "você é o dono",

      folTitle: "Pessoas que eu sigo",
      folFab: "Seguindo",
      folNoun: "seguindo",
      folRemove: "Deixar de seguir",
      folEmpty: "Você não segue ninguém.",
      folConfirm: "Deixar de seguir {0} pessoa(s)?",
    },
  };

  let ui = "en";
  try { ui = (chrome.i18n.getUILanguage() || navigator.language || "en").toLowerCase(); }
  catch (_) { ui = (navigator.language || "en").toLowerCase(); }
  const lang = ui.startsWith("pt") ? "pt" : "en";

  window.RFC_LANG = lang === "pt" ? "pt-BR" : "en-US";
  window.RFC_T = (key, ...args) => {
    const s = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
    return s.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));
  };
})();
