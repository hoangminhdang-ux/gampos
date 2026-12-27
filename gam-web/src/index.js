// gamcoffee.com: trang gọi món (file tĩnh) và API công khai cho khách, chung code và database với POS
import { shopApi } from '../../gam-pos/src/shop.js';
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    return u.pathname.startsWith('/api/shop/') ? shopApi(req, env, u.pathname.slice(9)) : env.ASSETS.fetch(req);
  },
};
