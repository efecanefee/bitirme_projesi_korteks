import { config } from 'zod';

// zod hızlandırma için new Function() dener. CSP (script-src 'self') bunu engeller ve her sayfa
// açılışında ihlal kaydı düşer; işlev bozulmaz ama ZAP/denetimde gürültü olur. Eşdeğer yola
// baştan geçilir.
config({ jitless: true });
