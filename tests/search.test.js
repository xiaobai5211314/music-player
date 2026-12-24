const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../js/ajax.v2.js'), 'utf8');

function player() {
    const messages = [];
    const notices = [];
    const closed = [];
    const rows = [];
    const rem = {
        loadPage: 1,
        wd: '古风 & 现场',
        source: 'all',
        mainList: {html: () => { rows.length = 0; }}
    };
    const musicList = [{item: []}, {item: []}];
    const context = {
        rem,
        musicList,
        mkPlayer: {method: 'POST', api: 'backend.php', loadcount: 20},
        layer: {
            msg(message, options) {
                notices.push(options);
                return messages.push(message);
            },
            close(id) { closed.push(id); }
        },
        console: {error() {}},
        addItem: (_, name) => rows.push(name),
        addListbar: value => { rem.footer = value; },
        addListhead() {},
        listToTop() {},
        dataBox() {},
        refreshList() {}
    };
    context.$ = () => ({remove: () => { rem.footer = undefined; }});
    context.$.ajaxSetup = () => {};
    context.$.ajax = options => {
        const xhr = {
            status: 200,
            options,
            reply(songs) {
                options.success(songs, 'success', xhr);
                options.complete(xhr);
            },
            fail(status) {
                options.error(xhr, status, status);
                options.complete(xhr);
            },
            abort() { xhr.fail('abort'); }
        };
        context.request = xhr;
        return xhr;
    };
    vm.runInNewContext(script, context, {filename: 'ajax.v2.js'});
    return {context, rem, rows, messages, notices, closed};
}

function song(id, source) {
    return {id, name: id, artist: ['测试歌手'], album: '测试专辑', source};
}

test('搜索提示跟随主题并在请求完成后关闭', () => {
    const {context, notices, closed} = player();
    context.ajaxSearch();
    assert.equal(notices[0].skin, 'claude-search-loading');
    assert.equal(notices[0].time, 0);
    assert.deepEqual(closed, []);

    context.request.fail('timeout');
    assert.deepEqual(closed, [1]);
});

test('短页后继续分页，空页结束', () => {
    const {context, rem, rows} = player();
    context.ajaxSearch();
    context.request.reply([song('第一页', 'kuwo')]);
    assert.equal(rem.footer, 'more');
    assert.equal(context.request.options.data.name, '古风 & 现场');
    assert.equal(context.request.options.data.pages, 1);

    context.ajaxSearch();
    assert.equal(context.request.options.data.pages, 2);
    context.request.reply([song('第二页', 'netease')]);
    assert.deepEqual(rows, ['第一页', '第二页']);
    assert.equal(rem.footer, 'more');

    context.ajaxSearch();
    assert.equal(context.request.options.data.pages, 3);
    context.request.reply([]);
    assert.equal(rem.footer, 'nomore');
    assert.deepEqual(rows, ['第一页', '第二页']);
});

test('下一页超时后可以重试原页', () => {
    const {context, rem, messages} = player();
    context.ajaxSearch();
    context.request.reply([song('第一页', 'kuwo')]);
    context.ajaxSearch();
    context.request.fail('timeout');
    assert.equal(rem.footer, 'more');
    assert.equal(messages.at(-1), '搜索超时，请重试');

    context.ajaxSearch();
    assert.equal(context.request.options.data.pages, 2);
    context.request.reply([song('第二页', 'kugou')]);
    assert.equal(rem.loadPage, 3);
});

test('切换关键词时取消前一次搜索', () => {
    const {context, rem, rows, messages} = player();
    context.ajaxSearch();
    const replaced = context.request;
    let canceled = false;
    const abort = replaced.abort;
    replaced.abort = () => { canceled = true; abort(); };

    rem.wd = '新关键词';
    context.ajaxSearch();
    assert.equal(canceled, true);
    assert.equal(context.request.options.data.name, '新关键词');
    context.request.reply([song('新结果', 'kuwo')]);
    assert.deepEqual(messages, ['搜索中', '搜索中']);
    assert.deepEqual(rows, ['新结果']);
});

test('旧 QQ 搜索来源回到聚合，其他来源可继续选中', () => {
    const frontend = fs.readFileSync(path.join(__dirname, '../js/functions.v2.js'), 'utf8');
    let dialog;
    const context = {
        $() {},
        rem: {},
        layer: {open: config => { dialog = config.content; }}
    };
    vm.runInNewContext(frontend, context, {filename: 'functions.v2.js'});

    for (const [source, selected] of [['qq', 'all'], ['tencent', 'all'], ['kuwo', 'kuwo']]) {
        context.rem.source = source;
        context.searchBox();
        const radios = [...dialog.matchAll(/name="source" value="([^"]+)"([^>]*)>/g)];
        assert.deepEqual(radios.map(radio => radio[1]), ['all', 'netease', 'kugou', 'kuwo']);
        assert.deepEqual(radios.filter(radio => radio[2].includes('checked')).map(radio => radio[1]), [selected]);
    }
});
