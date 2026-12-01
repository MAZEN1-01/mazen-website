(() => {
    'use strict';
    const grid = document.querySelector('.photo-grid');
    const videoGrid = document.querySelector('.video-grid');
    const dialog = document.querySelector('.photo-dialog');
    let current = 0;
    let opener = null;
    const links = () => Array.from(document.querySelectorAll('[data-photo]'));
    const render = (index) => {
        const photos = links();
        current = (index + photos.length) % photos.length;
        const link = photos[current];
        const thumbnail = link.querySelector('img');
        const image = dialog.querySelector('.viewer-image');
        image.alt = thumbnail.alt;
        image.src = link.href;
        dialog.querySelector('#viewer-caption').textContent = thumbnail.alt;
        dialog.querySelector('#viewer-counter').textContent = `الصورة ${current + 1} من ${photos.length}`;
    };
    if (dialog && typeof dialog.showModal === 'function') {
        grid.addEventListener('click', event => {
            const link = event.target.closest('[data-photo]');
            if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
            event.preventDefault();
            opener = link;
            render(links().indexOf(link));
            dialog.showModal();
            document.body.classList.add('viewer-open');
            dialog.querySelector('.viewer-close').focus();
        });
        dialog.querySelector('.viewer-close').addEventListener('click', () => dialog.close());
        dialog.querySelector('.viewer-prev').addEventListener('click', () => render(current - 1));
        dialog.querySelector('.viewer-next').addEventListener('click', () => render(current + 1));
        dialog.addEventListener('keydown', event => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                render(current + (event.key === 'ArrowRight' ? 1 : -1));
            }
        });
        dialog.addEventListener('click', event => {
            const bounds = dialog.getBoundingClientRect();
            if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
        });
        dialog.addEventListener('close', () => {
            document.body.classList.remove('viewer-open');
            opener?.focus();
        });
    }
    // Delegate to both grids so newly loaded works receive the same interaction.
    const tiltMotion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let activeCard = null;
    let pendingFrame = 0;
    const resetTilt = () => {
        cancelAnimationFrame(pendingFrame);
        pendingFrame = 0;
        if (!activeCard) return;
        activeCard.classList.remove('is-tilting');
        ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y'].forEach(name => activeCard.style.removeProperty(name));
        activeCard = null;
    };
    [grid, videoGrid].forEach(surface => {
        surface.addEventListener('pointermove', event => {
            if (!tiltMotion.matches || event.pointerType === 'touch') return;
            const card = event.target.closest('.photo-card, .video-card');
            const video = card?.querySelector('video');
            if (!card || (video && card.classList.contains('is-viewing'))) {
                resetTilt();
                return;
            }
            if (activeCard !== card) {
                resetTilt();
                activeCard = card;
            }
            // Measure the untransformed grid, avoiding feedback from the card tilt.
            const bounds = surface.getBoundingClientRect();
            const x = Math.max(0, Math.min(1, (event.clientX - bounds.left - card.offsetLeft) / card.offsetWidth));
            const y = Math.max(0, Math.min(1, (event.clientY - bounds.top - card.offsetTop) / card.offsetHeight));
            cancelAnimationFrame(pendingFrame);
            pendingFrame = requestAnimationFrame(() => {
                card.style.setProperty('--tilt-x', `${(0.5 - y) * 24}deg`);
                card.style.setProperty('--tilt-y', `${(x - 0.5) * 24}deg`);
                card.style.setProperty('--glare-x', `${x * 100}%`);
                card.style.setProperty('--glare-y', `${y * 100}%`);
                card.classList.add('is-tilting');
            });
        });
        surface.addEventListener('pointerout', event => {
            if (activeCard && !activeCard.contains(event.relatedTarget)) resetTilt();
        });
        surface.addEventListener('pointercancel', resetTilt);
        surface.addEventListener('click', resetTilt);
    });
    tiltMotion.addEventListener('change', resetTilt);
    window.addEventListener('blur', resetTilt);
    document.addEventListener('visibilitychange', resetTilt);
    document.addEventListener('play', resetTilt, true);
    ['play', 'pause', 'ended'].forEach(type => document.addEventListener(type, event => {
        if (event.target.tagName === 'VIDEO') {
            event.target.closest('.video-card')?.classList.toggle('is-playing', !event.target.paused && !event.target.ended);
        }
    }, true));
    const prepareVideoCards = () => {
        videoGrid.querySelectorAll('.video-card').forEach(card => {
            if (card.querySelector('.video-start')) return;
            const video = card.querySelector('video');
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'video-start';
            button.setAttribute('aria-label', `تشغيل ${video.getAttribute('aria-label') || 'المقطع'}`);
            const icon = document.createElement('span');
            icon.className = 'video-start-icon';
            icon.setAttribute('aria-hidden', 'true');
            icon.textContent = '▶';
            button.append(icon);
            card.append(button);
            video.controls = false;
            const resetPreview = () => {
                video.controls = false;
                card.classList.remove('is-viewing');
                button.hidden = false;
            };
            button.addEventListener('click', async () => {
                resetTilt();
                card.classList.add('is-viewing');
                video.controls = true;
                button.hidden = true;
                try {
                    await video.play();
                    video.focus();
                } catch {
                    resetPreview();
                    button.focus();
                }
            });
            video.addEventListener('ended', resetPreview);
            video.addEventListener('error', resetPreview);
            video.tabIndex = 0;
        });
    };
    prepareVideoCards();
    // Static files remain the source of truth; GitHub Pages needs no server or database.
    const loadWorks = async () => {
        const response = await fetch('content/works.json', { cache: 'no-cache' });
        if (response.status === 404) return;
        if (!response.ok) throw new Error('manifest');
        const data = await response.json();
        if (!Array.isArray(data.items)) throw new Error('manifest');
        const photos = document.createDocumentFragment();
        const videos = document.createDocumentFragment();
        const seen = new Set();
        for (const item of [...data.items].reverse()) {
            if (!item || !['photo', 'video'].includes(item.type) || typeof item.title !== 'string' || typeof item.src !== 'string' || seen.has(item.src)) continue;
            // Only local uploaded media are accepted; no injected markup or external URLs.
            const extensions = item.type === 'photo' ? /\.(jpe?g|png|webp)$/i : /\.(mp4|webm)$/i;
            if (!/^assets\/uploads\/[a-zA-Z0-9_-]+\.[a-z0-9]+$/i.test(item.src) || !extensions.test(item.src)) continue;
            seen.add(item.src);
            const figure = document.createElement('figure');
            figure.className = item.type === 'photo' ? 'photo-card' : 'video-card';
            const title = item.title.slice(0, 120);
            if (item.type === 'photo') {
                const anchor = document.createElement('a');
                anchor.href = item.src;
                anchor.className = 'photo-link';
                anchor.dataset.photo = '';
                anchor.setAttribute('aria-label', `عرض الصورة: ${title}`);
                const img = document.createElement('img');
                img.src = item.src;
                img.alt = title;
                img.loading = 'lazy';
                img.decoding = 'async';
                const zoom = document.createElement('span');
                zoom.className = 'photo-zoom';
                zoom.textContent = '+';
                zoom.setAttribute('aria-hidden', 'true');
                anchor.append(img, zoom);
                figure.append(anchor);
            } else {
                const video = document.createElement('video');
                video.src = item.src;
                video.controls = true;
                video.playsInline = true;
                video.preload = 'metadata';
                video.setAttribute('aria-label', title);
                const fallback = document.createElement('a');
                fallback.href = item.src;
                fallback.textContent = 'فتح المقطع مباشرة';
                video.append(fallback);
                figure.append(video);
            }
            const caption = document.createElement('figcaption');
            const label = document.createElement('span');
            label.textContent = title;
            const signature = document.createElement('span');
            signature.lang = 'en';
            signature.textContent = 'MAZEN';
            caption.append(label, signature);
            figure.append(caption);
            (item.type === 'photo' ? photos : videos).append(figure);
        }
        grid.prepend(photos);
        videoGrid.prepend(videos);
        prepareVideoCards();
        document.querySelector('#photo-count').textContent = grid.children.length;
        document.querySelector('#video-count').textContent = videoGrid.children.length;
    };
    loadWorks().catch(() => {
        const status = document.querySelector('#works-status');
        status.textContent = 'تعذّر تحميل الأعمال المضافة حديثًا. يمكنك تحديث الصفحة للمحاولة مجددًا.';
        status.hidden = false;
    });
    document.addEventListener('play', event => {
        if (event.target.tagName === 'VIDEO') document.querySelectorAll('video').forEach(video => { if (video !== event.target) video.pause(); });
    }, true);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) document.querySelectorAll('video').forEach(video => video.pause());
    });
})();
