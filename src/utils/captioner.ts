// Subtitles that fill in word by word. Voices that report word positions drive it exactly; many
// Chrome voices report none, so until a position arrives the words are paced to the speaking rate.

const MS_PER_CHAR = 62;
const STOP_PAUSE_MS = 280;
const START_GRACE_MS = 1500;

export function createCaptioner(show: (text: string) => void) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let line = '';

    const stop = () => {
        clearTimeout(timer);
        timer = undefined;
    };

    const pace = (rate: number) => {
        const ends = [...line.matchAll(/\S+/g)].map((m) => (m.index ?? 0) + m[0].length);
        const step = (i: number) => {
            if (i >= ends.length) return;
            show(line.slice(0, ends[i]));
            const length = ends[i] - (i ? ends[i - 1] : 0);
            const pause = /[.?!]$/.test(line.slice(0, ends[i])) ? STOP_PAUSE_MS : 0;
            timer = setTimeout(() => step(i + 1), (length * MS_PER_CHAR + pause) / rate);
        };
        step(0);
    };

    return {
        /** A new line is queued. If the voice never says it has started, the words still appear. */
        queue(text: string, rate = 1) {
            stop();
            line = text;
            show('');
            timer = setTimeout(() => pace(rate), START_GRACE_MS);
        },
        start(text: string, rate = 1) {
            stop();
            line = text;
            pace(rate);
        },
        /** The voice has reached the word at `charIndex`. */
        word(charIndex: number) {
            stop();
            const rest = /^\s*\S+/.exec(line.slice(charIndex));
            show(line.slice(0, charIndex + (rest ? rest[0].length : 0)));
        },
        showAll(text: string) {
            stop();
            show(text);
        },
        stop,
    };
}
