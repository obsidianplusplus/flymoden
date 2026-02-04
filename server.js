const express = require('express');
const axios = require('axios');
const cookieParser = require('cookie-parser');
const bodyParser = require('body-parser');
const path = require('path');
const qs = require('querystring');
const fs = require('fs');
const crypto = require('crypto');
const xml2js = require('xml2js');

const app = express();
const PORT = 3000;

// 中间件
app.use(cookieParser());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// 配置
const ROUTER_IP = '192.168.88.1';
const BASE_URL = `http://${ROUTER_IP}`;

// ------------------- 加密/MD5 工具 -------------------

function hex_hmac_md5(key, data) {
    return crypto.createHmac('md5', key).update(data).digest('hex');
}

const Base64 = {
    _keyStr: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=",
    encode: function (e) {
        var t = "";
        var n, r, i, s, o, u, a;
        var f = 0;
        e = Base64._utf8_encode(e);
        while (f < e.length) {
            n = e.charCodeAt(f++);
            r = e.charCodeAt(f++);
            i = e.charCodeAt(f++);
            s = n >> 2;
            o = (n & 3) << 4 | r >> 4;
            u = (r & 15) << 2 | i >> 6;
            a = i & 63;
            if (isNaN(r)) { u = a = 64 } else if (isNaN(i)) { a = 64 }
            t = t + this._keyStr.charAt(s) + this._keyStr.charAt(o) + this._keyStr.charAt(u) + this._keyStr.charAt(a)
        }
        return t
    },
    decode: function (e) {
        var t = "";
        var n, r, i;
        var s, o, u, a;
        var f = 0;
        e = e.replace(/[^A-Za-z0-9+/=]/g, "");
        while (f < e.length) {
            s = this._keyStr.indexOf(e.charAt(f++));
            o = this._keyStr.indexOf(e.charAt(f++));
            u = this._keyStr.indexOf(e.charAt(f++));
            a = this._keyStr.indexOf(e.charAt(f++));
            n = s << 2 | o >> 4;
            r = (o & 15) << 4 | u >> 2;
            i = (u & 3) << 6 | a;
            t = t + String.fromCharCode(n);
            if (u != 64) {
                t = t + String.fromCharCode(r)
            }
            if (a != 64) {
                t = t + String.fromCharCode(i)
            }
        }
        t = Base64._utf8_decode(t);
        return t
    },
    _utf8_encode: function (e) {
        e = e.replace(/\r\n/g, "\n");
        var t = "";
        for (var n = 0; n < e.length; n++) {
            var r = e.charCodeAt(n);
            if (r < 128) { t += String.fromCharCode(r) }
            else if (r > 127 && r < 2048) { t += String.fromCharCode(r >> 6 | 192); t += String.fromCharCode(r & 63 | 128) }
            else { t += String.fromCharCode(r >> 12 | 224); t += String.fromCharCode(r >> 6 & 63 | 128); t += String.fromCharCode(r & 63 | 128) }
        }
        return t
    },
    _utf8_decode: function (e) {
        var t = "";
        var n = 0;
        var r = c1 = c2 = 0;
        while (n < e.length) {
            r = e.charCodeAt(n);
            if (r < 128) {
                t += String.fromCharCode(r);
                n++
            } else if (r > 191 && r < 224) {
                c2 = e.charCodeAt(n + 1);
                t += String.fromCharCode((r & 31) << 6 | c2 & 63);
                n += 2
            } else {
                c2 = e.charCodeAt(n + 1);
                c3 = e.charCodeAt(n + 2);
                t += String.fromCharCode((r & 15) << 12 | (c2 & 63) << 6 | c3 & 63);
                n += 3
            }
        }
        return t
    }
};

String.prototype.replaceCharAt = function (n, c) {
    return this.substr(0, n) + c + this.substr(n + 1, this.length - 1 - n);
}

// 基于 tools.js 更新的加密函数
function password_encode(password, secret, timestamp, timestamp_start) {
    try {
        var charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

        // 计算动态时间戳: Hex(原始TS + (现在 - 开始))
        var now = parseInt(Date.now() / 1000);
        var time_stamp = (parseInt("0x" + timestamp, 16) + (now - timestamp_start)).toString(16);

        var message = time_stamp + ":" + password;
        var base64Str = Base64.encode(message);
        var parse16 = parseInt("0x" + secret, 16);
        var first = charset[base64Str.length % charset.length];
        var tmp = "";
        for (var i = 0; i < 4; i++) {
            tmp += charset[((parse16 >> (i * 8)) & 0xff) % charset.length];
        }
        tmp += base64Str;
        base64Str = tmp;
        for (var i = 0; i < 4; i++) {
            var num = ((parse16 >> (i * 8)) & 0xff) % base64Str.length;
            var chr = base64Str.substr(num, 1);
            var chrtotal = base64Str.substr(i % base64Str.length, 1);
            base64Str = base64Str.replaceCharAt(num, chrtotal).replaceCharAt(i % base64Str.length, chr);
        }
        base64Str = first + base64Str;
        return base64Str;
    } catch (e) {
        console.error('[CRIT] 密码加密错误:', e.message);
        return null;
    }
}

function password_decode(str, secret) {
    try {
        var parse16 = parseInt("0x" + secret, 16);
        str = str.slice(1);
        for (var i = 4 - 1; i >= 0; i--) {
            var num = ((parse16 >> (i * 8)) & 0xff) % str.length;
            var chr = str.substr(num, 1);
            var chrtotal = str.substr(i % str.length, 1);
            str = str.replaceCharAt(num, chrtotal).replaceCharAt(i % str.length, chr);
        }
        var password = Base64.decode(str.slice(4));
        return password;
    } catch (e) {
        console.error('[CRIT] 密码解密错误:', e.message);
        return null;
    }
}

// -----------------------------------------------------------

let sessionCookie = '';
let g_encrytp_state = false;
let g_priKey = '';
let g_timestamp = '';
let g_timestamp_start = 0;

// 辅助函数: 获取加密配置
async function getEncryConfig() {
    try {
        console.log('[DEBUG] 正在检查加密配置...');
        const response = await axios.post(`${BASE_URL}/config/global/config.xml`, {}, {
            headers: { 'Content-Type': 'application/xml' }
        });
        const match = response.data.match(/<encrypt>(\d+)<\/encrypt>/);
        if (match) {
            g_encrytp_state = match[1] === '1';
            console.log(`[DEBUG] 加密状态: ${g_encrytp_state}`);
        } else {
            console.log('[DEBUG] 无法解析配置, 默认为 false');
            g_encrytp_state = false;
        }
    } catch (e) {
        console.log('[DEBUG] 配置获取失败, 默认为 false', e.message);
        g_encrytp_state = false;
    }
}

// 辅助函数: 获取私钥
async function getPrikey() {
    try {
        console.log('[DEBUG] 正在获取同步密钥...');
        const response = await axios.post(`${BASE_URL}/goform/sync`, {}, {
            headers: { 'Content-Type': 'application/x-mgdata' }
        });
        const keyHeader = response.headers['x-mg-private'];
        if (keyHeader) {
            const parts = keyHeader.split('x');
            g_priKey = parts[0];
            g_timestamp = parts[1];
            g_timestamp_start = parseInt(Date.now() / 1000); // 初始化开始时间
            console.log(`[DEBUG] 密钥: ${g_priKey}, 时间戳: ${g_timestamp}, 开始时间: ${g_timestamp_start}`);
            return true;
        }
        return false;
    } catch (e) {
        console.log('[DEBUG] 同步失败', e.message);
        return false;
    }
}


async function loginToRouter() {
    console.log('------------------------------------------------');
    console.log('[DEBUG] 开始登录流程...');

    // 1. 检查加密
    await getEncryConfig();

    // 2. 如果需要，获取密钥
    if (g_encrytp_state) {
        await getPrikey();
    }

    // 3. 准备载荷
    const loginKey = "0123456789"; // 来自 login.js 的静态密钥
    const username = "admin";
    const password = "admin";

    // HMAC MD5 哈希 (login.js 的标准行为)
    const usernameHash = hex_hmac_md5(loginKey, username);
    const passwordHash = hex_hmac_md5(loginKey, password);

    const rawPayload = {
        username: usernameHash,
        password: passwordHash
    };

    let postData = JSON.stringify(rawPayload);
    let contentType = 'application/json';

    // 4. 如果需要，进行加密
    if (g_encrytp_state) {
        console.log('[DEBUG] 正在加密载荷...');
        postData = password_encode(postData, g_priKey, g_timestamp, g_timestamp_start);
        contentType = 'application/x-mgdata';
    } else {
        console.log('[DEBUG] 发送明文载荷...');
    }

    try {
        const formResponse = await axios.post(`${BASE_URL}/goform/login`, postData, {
            headers: {
                'Content-Type': contentType,
                'Referer': `${BASE_URL}/common/login.html`
            },
            validateStatus: null
        });

        console.log(`[DEBUG] 登录响应状态: ${formResponse.status}`);

        if (formResponse.headers['set-cookie']) {
            sessionCookie = formResponse.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
            console.log('[DEBUG] 登录成功! 获取到 Cookie。');
            return true;
        }

        if (formResponse.data && formResponse.data.retcode === 0) {
            console.log('[DEBUG] 登录成功 (返回代码 0)');
            return true;
        }

        console.log('[DEBUG] 登录失败。响应体:', formResponse.data);
        return false;

    } catch (error) {
        console.error('[CRIT] 登录异常:', error.message);
        return false;
    }
}

app.get('/api/data', async (req, res) => {
    try {
        if (!sessionCookie) await loginToRouter();

        if (!sessionCookie) {
            return res.status(500).json({ error: '登录失败', logs: '请检查服务器控制台' });
        }

        // 获取数据: 需要 "keys"
        const keys = ["mnet_rsrp", "mnet_rssi", "mnet_rsrq", "mnet_sinr", "mnet_snr", "mnet_ca_count", "mnet_ca_list", "mnet_sysmode", "mnet_ecio", "mnet_rscp"];
        const rawPayload = { keys: keys };

        let dataPayload = JSON.stringify(rawPayload);
        let contentType = 'application/json';

        if (g_encrytp_state) {
            dataPayload = password_encode(dataPayload, g_priKey, g_timestamp, g_timestamp_start);
            contentType = 'application/x-mgdata';
        }

        const dataResponse = await axios.post(`${BASE_URL}/action/get_mgdb_params`, dataPayload, {
            headers: {
                'Cookie': sessionCookie,
                'Content-Type': contentType,
                'Referer': `${BASE_URL}/common/home.html`
            }
        });

        let responseData = dataResponse.data;

        // 如果是加密响应，则解密
        if (g_encrytp_state && typeof responseData === 'string') {
            // 处理密钥更新
            if (dataResponse.headers['x-mg-private']) {
                const parts = dataResponse.headers['x-mg-private'].split('x');
                g_priKey = parts[0];
                g_timestamp = parts[1];
                g_timestamp_start = parseInt(Date.now() / 1000); // 密钥更新时重置开始时间
            }
            responseData = password_decode(responseData, g_priKey);
            try { responseData = JSON.parse(responseData); } catch (e) { }
        }

        if (responseData && responseData.retcode !== 0) {
            console.log('[DEBUG] 会话过期/无效 (retcode != 0)。正在重试登录...');
            await loginToRouter();

            if (g_encrytp_state) {
                // 我们是否应该更新时间？除非密钥改变，否则不一定。
                // 但是 password_encode 使用 Date.now()，所以它是新的。
                dataPayload = password_encode(JSON.stringify(rawPayload), g_priKey, g_timestamp, g_timestamp_start);
            }

            const retryResponse = await axios.post(`${BASE_URL}/action/get_mgdb_params`, dataPayload, {
                headers: {
                    'Cookie': sessionCookie,
                    'Content-Type': contentType,
                    'Referer': `${BASE_URL}/html/settings.html`
                }
            });

            let retryData = retryResponse.data;
            if (g_encrytp_state && typeof retryData === 'string') {
                if (retryResponse.headers['x-mg-private']) {
                    const parts = retryResponse.headers['x-mg-private'].split('x');
                    g_priKey = parts[0];
                    g_timestamp = parts[1];
                    g_timestamp_start = parseInt(Date.now() / 1000);
                }
                retryData = password_decode(retryData, g_priKey);
                try { retryData = JSON.parse(retryData); } catch (e) { }
            }

            return res.json(retryData);
        }

        res.json(responseData);

    } catch (error) {
        console.error('[ERROR] API 处理程序错误:', error.message);
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
    console.log('模式: 实时 (代理 192.168.88.1)');
});
