(function() {
  'use strict';

  function hideOverlay(overlay) {
    if (!overlay || overlay.dataset.hiding === '1') return;
    overlay.dataset.hiding = '1';
    overlay.classList.add('fade-out');
    document.body.classList.add('content-loaded');
    document.body.style.visibility = 'visible';
    document.body.style.opacity = '1';
    document.querySelectorAll('.animate-in').forEach(el => {
      el.style.animationPlayState = 'running';
    });
    setTimeout(function() {
      overlay.style.display = 'none';
    }, 450);
  }

  document.addEventListener('DOMContentLoaded', function() {
    const loadingOverlay = document.getElementById('loading-overlay');
    if (!loadingOverlay) return;

    const messages = getLoadingMessages();
    const randomMessage = messages[Math.floor(Math.random() * messages.length)];
    const loadingText = loadingOverlay.querySelector('.loading-text');
    if (loadingText) {
      loadingText.textContent = randomMessage;
    }

    const fallbackTimer = setTimeout(function() {
      hideOverlay(loadingOverlay);
    }, 1600);

    const completeLoad = function() {
      clearTimeout(fallbackTimer);
      setTimeout(function() {
        hideOverlay(loadingOverlay);
      }, 200);
    };

    if (document.readyState === 'complete') {
      completeLoad();
    } else {
      window.addEventListener('load', completeLoad, { once: true });
    }

    setupNavigationLoader();
  });
  
  function getLoadingMessages() {
    const path = window.location.pathname;
    
    if (path.includes('custom-maker')) {
      return [
        "Designing your dream cake...",
        "Mixing custom ingredients...",
        "Icing your creation...",
        "Adding personalized touches...",
        "Preparing your unique order..."
      ];
    }
    
    return [
      "Baking something delicious...",
      "Whisking up magic...",
      "Almost ready to serve...",
      "Fresh from the oven...",
      "Creating cloud treats...",
      "Sprinkling some joy..."
    ];
  }
  
  function setupNavigationLoader() {
    document.addEventListener('click', function(e) {
      const link = e.target.closest('a');
      
      if (link && 
          link.href && 
          !link.href.includes('#') && 
          link.target !== '_blank' &&
          link.href !== window.location.href &&
          isInternalLink(link.href)) {
        
        e.preventDefault();
        
        const loadingOverlay = document.getElementById('loading-overlay');
        if (loadingOverlay) {
          loadingOverlay.style.display = 'flex';
          loadingOverlay.classList.remove('fade-out');
          
          const loadingText = loadingOverlay.querySelector('.loading-text');
          if (loadingText) {
            const navMessages = [
              "Heading to the kitchen...",
              "Getting things ready...",
              "Preparing next page...",
              "Almost there..."
            ];
            loadingText.textContent = navMessages[Math.floor(Math.random() * navMessages.length)];
          }
          
          setTimeout(() => {
            window.location.href = link.href;
          }, 300);
        }
      }
    });
  }
  
  function isInternalLink(url) {
    try {
      const linkUrl = new URL(url, window.location.href);
      const currentUrl = new URL(window.location.href);
      return linkUrl.hostname === currentUrl.hostname;
    } catch {
      return false;
    }
  }
  
})();