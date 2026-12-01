(() => {
    "use strict";

    const time = document.getElementById("time");
    if (time) {
        const formatter = new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Riyadh",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        });
        const updateTime = () => {
            const now = new Date();
            time.textContent = formatter.format(now);
            time.dateTime = now.toISOString();
        };
        updateTime();
        setInterval(updateTime, 30000);
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) updateTime();
        });
    }

    const deck = document.querySelector('.swap-deck');
    if (deck) {
        const cards = [...deck.querySelectorAll('.swap-card')];
        const pause = document.querySelector('.swap-pause');
        const counter = document.querySelector('#swap-counter');
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        let front = 0;
        let busy = false;
        let paused = false;
        let visible = true;
        let timer;
        const schedule = () => {
            clearInterval(timer);
            if (!paused && !reduced.matches && !document.hidden && visible) timer = setInterval(() => advance(false), 4000);
        };
        const advance = (manual = true) => {
            if (busy) return;
            busy = true;
            const outgoing = cards[front];
            if (!reduced.matches) outgoing.classList.add('is-leaving');
            setTimeout(() => {
                front = (front + 1) % cards.length;
                cards.forEach((card, index) => card.dataset.slot = (index - front + cards.length) % cards.length);
                outgoing.classList.remove('is-leaving');
                counter.textContent = `${String(front + 1).padStart(2, '0')} / 03`;
                busy = false;
            }, reduced.matches ? 0 : 320);
            if (manual) schedule();
        };
        deck.addEventListener('click', () => advance());
        pause.addEventListener('click', () => {
            paused = !paused;
            pause.setAttribute('aria-pressed', String(paused));
            pause.textContent = paused ? 'تشغيل الحركة' : 'إيقاف الحركة';
            pause.setAttribute('aria-label', paused ? 'تشغيل التبديل التلقائي' : 'إيقاف التبديل التلقائي');
            schedule();
        });
        const syncMotion = () => { pause.hidden = reduced.matches; schedule(); };
        reduced.addEventListener('change', syncMotion);
        document.addEventListener('visibilitychange', schedule);
        if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
            visible = entries[0].isIntersecting;
            schedule();
        }, { threshold: .2 }).observe(deck);
        syncMotion();
    }
})();
