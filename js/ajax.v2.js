/**************************************************
 * MKOnlinePlayer v2.4
 * Ajax 后台数据交互请求模块
 * 编写：mengkun(https://mkblog.cn)
 * 时间：2018-3-11
 *************************************************/

// 全局 AJAX 响应净化器：自动剥离 PHP Warning/Notice 前缀，保障在任何 PHP 环境下均可安全反序列化 JSON
$.ajaxSetup({
    dataFilter: function(data, type) {
        if (typeof data === "string") {
            var trimmed = data.trim();
            if (trimmed.startsWith("<")) {
                var jsonStart = trimmed.search(/[{\[]/);
                var jsonpStart = trimmed.search(/[A-Za-z_$][A-Za-z0-9_$.]*\s*\(/);
                if (jsonpStart !== -1 && (jsonStart === -1 || jsonpStart < jsonStart)) {
                    return trimmed.substring(jsonpStart);
                } else if (jsonStart !== -1) {
                    return trimmed.substring(jsonStart);
                }
            }
        }
        return data;
    }
});

// ajax加载搜索结果
var activeSearch = null;

function ajaxSearch() {
    if(rem.wd === ""){
        layer.msg('搜索内容不能为空', {anim:6});
        return false;
    }
    
    var page = rem.loadPage;
    if (activeSearch) activeSearch.abort();
    if (page === 1) {
        if (rem.dislist === 0) $("#list-foot").remove();
        var tmpLoading = layer.msg('搜索中', {
            skin: 'claude-search-loading',
            time: 0,
            shade: 0.01,
            anim: -1
        });
    }

    function searchError(xhr, status, error) {
        if (status === "abort") return;
        if (page > 1 && rem.dislist === 0) {
            $("#list-foot").remove();
            addListbar("more");
        }
        layer.msg(status === "timeout" ? '搜索超时，请重试' : '搜索结果获取失败，请重试');
        console.error("搜索失败", xhr.status, status, error);
    }

    activeSearch = $.ajax({
        type: mkPlayer.method, 
        url: mkPlayer.api, 
        data: {
            types: "search",
            count: mkPlayer.loadcount,
            source: rem.source,
            pages: page,
            name: rem.wd,
            _t: Date.now()
        },
        timeout: 40000,
        dataType : (mkPlayer.method === "POST" ? "json" : "jsonp"),
        complete: function(xhr) {
            if (activeSearch === xhr) activeSearch = null;
            if(tmpLoading) layer.close(tmpLoading);    // 关闭加载中动画
        },  // complete
        success: function(jsonData, status, xhr){
            if (!Array.isArray(jsonData)) {
                searchError(xhr, "parsererror", "Invalid search response");
                return;
            }
            if (page > 1 && rem.dislist !== 0) return;
            
            // 调试信息输出
            if(mkPlayer.debug) {
                console.debug("搜索结果数：" + jsonData.length);
            }
            
            if(page === 1)   // 加载第一页，清空列表
            {
                if(jsonData.length === 0)   // 返回结果为零
                {
                    layer.msg('没有找到相关歌曲', {anim:6});
                    return false;
                }
                musicList[0].item = [];
                if (rem.playlist === 0 && musicList[1]) {
                    musicList[1].item = []; // 搜索新关键词时，同步清空正在播放队列中上一批搜索的旧歌曲
                }
                rem.mainList.html('');   // 清空列表中原有的元素
                addListhead();      // 加载列表头
            } else {
                $("#list-foot").remove();     //已经是加载后面的页码了，删除之前的“加载更多”提示
            }
            
            if(jsonData.length === 0)
            {
                addListbar("nomore");  // 加载完了
                return false;
            }
            
            var tempItem = [], no = musicList[0].item.length;
            
            for (var i = 0; i < jsonData.length; i++) {
                no ++;
                tempItem =  {
                    id: jsonData[i].id,  // 音乐ID
                    name: jsonData[i].name,  // 音乐名字
                    artist: jsonData[i].artist[0], // 艺术家名字
                    album: jsonData[i].album,    // 专辑名字
                    source: jsonData[i].source,     // 音乐来源
                    url_id: jsonData[i].url_id,  // 链接ID
                    pic_id: jsonData[i].pic_id,  // 封面ID
                    lyric_id: jsonData[i].lyric_id,  // 歌词ID
                    pic: null,    // 专辑图片
                    url: null   // mp3链接
                };
                musicList[0].item.push(tempItem);   // 保存到搜索结果临时列表中
                if (rem.playlist === 0 && musicList[1] && musicList[1].item) {
                    musicList[1].item.push(tempItem);   // 保持正在播放队列与搜索结果实时同步
                }
                addItem(no, tempItem.name, tempItem.artist, tempItem.album);  // 在前端显示
            }
            
            rem.dislist = 0;    // 当前显示的是搜索列表
            rem.loadPage = page + 1;
            
            dataBox("list");    // 在主界面显示出播放列表
            refreshList();  // 刷新列表，添加正在播放样式
            
            // 来源返回不足一页时，后续页仍可能有结果。
            addListbar("more");
            
            if(page === 1) listToTop();    // 播放列表滚动到顶部
        },   //success
        error: searchError
    });//ajax
}

// 完善获取音乐信息
// 音乐所在列表ID、音乐对应ID、回调函数、是否强制拉取最新链接
function ajaxUrl(music, callback, forceRefresh)
{
    // 如果已有数据且未要求强刷，直接回调
    if(!forceRefresh && music.url && music.url !== "err") {
        callback(music);
        return true;
    }
    music.url = null;
    // id为空，赋值链接错误。直接回调
    if(!music.id) {
        music.url = "err";
        updateMinfo(music); // 更新音乐信息
        callback(music);
        return true;
    }
    
    var artistStr = Array.isArray(music.artist) ? music.artist.join(" ") : (music.artist || "");
    var reqData = "types=url&id=" + encodeURIComponent(music.id) + 
                  "&source=" + encodeURIComponent(music.source) + 
                  "&name=" + encodeURIComponent(music.name || "") + 
                  "&artist=" + encodeURIComponent(artistStr) + 
                  "&_t=" + new Date().getTime();

    $.ajax({ 
        type: mkPlayer.method, 
        url: mkPlayer.api,
        data: reqData,
        dataType : (mkPlayer.method === "POST" ? "json" : "jsonp"),
        success: function(jsonData){
            // 调试信息输出
            if(mkPlayer.debug) {
                console.debug("歌曲链接：" + jsonData.url);
            }
            if(jsonData && jsonData.fallback) {
                console.log('[Ajax] 自动跨平台切源成功: ' + jsonData.fallback_source + ' -> ' + (jsonData.matched_name || music.name));
            }
            
            // 解决网易云音乐部分歌曲无法播放问题
            if(music.source == "netease") {
                if(jsonData && jsonData.url) {
                    jsonData.url = jsonData.url.replace(/m7c.music./g, "m7.music.");
                    jsonData.url = jsonData.url.replace(/m8c.music./g, "m8.music.");
                }
            } else if(music.source == "baidu") {    // 解决百度音乐防盗链
                if(jsonData && jsonData.url) {
                    jsonData.url = jsonData.url.replace(/http:\/\/zhangmenshiting.qianqian.com/g, "https://gss0.bdstatic.com/y0s1hSulBw92lNKgpU_Z2jR7b2w6buu");
                }
            }
            
            if(!jsonData || !jsonData.url) {
                music.url = "err";
            } else {
                var finalUrl = jsonData.url;
                if(/^http:\/\//i.test(finalUrl) || /kuwo\.cn/i.test(finalUrl)) {
                    if(finalUrl.indexOf('types=stream') === -1) {
                        var streamRel = 'backend.php?types=stream&url=' + encodeURIComponent(finalUrl);
                        try {
                            finalUrl = new URL(streamRel, window.location.href).href;
                        } catch (e) {
                            finalUrl = streamRel;
                        }
                    }
                }
                music.url = finalUrl;
            }
            
            updateMinfo(music); // 更新音乐信息
            
            callback(music);    // 回调函数
            return true;
        },   //success
        error: function(XMLHttpRequest, textStatus, errorThrown) {
            layer.msg('歌曲链接获取失败 - ' + XMLHttpRequest.status);
            console.error(XMLHttpRequest + textStatus + errorThrown);
        }   // error 
    }); //ajax
    
}

// 完善获取音乐封面图
// 包含音乐信息的数组、回调函数
function ajaxPic(music, callback)
{
    // 已经有数据，直接回调
    if(music.pic && music.pic !== "err") {
        callback(music);
        return true;
    }
    // pic_id 为空，赋值链接错误。直接回调
    if(!music.pic_id) {
        music.pic = "err";
        updateMinfo(music); // 更新音乐信息
        callback(music);
        return true;
    }
    
    $.ajax({ 
        type: mkPlayer.method, 
        url: mkPlayer.api,
        data: "types=pic&id=" + music.pic_id + "&source=" + music.source + "&_t=" + new Date().getTime(),
        dataType : (mkPlayer.method === "POST" ? "json" : "jsonp"),
        success: function(jsonData){
            // 调试信息输出
            if(mkPlayer.debug) {
                console.log("歌曲封面：" + jsonData.url);
            }
            
            if(jsonData.url !== "") {
                music.pic = jsonData.url;    // 记录结果
            } else {
                music.pic = "err";
            }
            
            updateMinfo(music); // 更新音乐信息
            
            callback(music);    // 回调函数
            return true;
        },   //success
        error: function(XMLHttpRequest, textStatus, errorThrown) {
            layer.msg('歌曲封面获取失败 - ' + XMLHttpRequest.status);
            console.error(XMLHttpRequest + textStatus + errorThrown);
        }   // error 
    }); //ajax
    
}

// ajax加载用户歌单
// 参数：歌单网易云 id, 歌单存储 id，回调函数
function ajaxPlayList(lid, id, callback) {
    if(!lid) return false;
    
    // 已经在加载了，跳过
    if(musicList[id].isloading === true) {
        return true;
    }
    
    musicList[id].isloading = true; // 更新状态：列表加载中
    
    $.ajax({
        type: mkPlayer.method, 
        url: mkPlayer.api, 
        data: "types=playlist&id=" + lid + "&_t=" + new Date().getTime(),
        dataType : (mkPlayer.method === "POST" ? "json" : "jsonp"),
        complete: function(XMLHttpRequest, textStatus) {
            musicList[id].isloading = false;    // 列表已经加载完了
        },  // complete
        success: function(jsonData){
            if(!jsonData || !jsonData.playlist) {
                $(".sheet-item[data-no='" + id + "'] .sheet-name").html('<span style="color: #EA8383">读取失败</span>');
                return false;
            }
            
            var pl = jsonData.playlist;
            var creatorNick = (pl.creator && pl.creator.nickname) ? pl.creator.nickname : "";
            var creatorAvatar = (pl.creator && pl.creator.avatarUrl) ? pl.creator.avatarUrl : "";
            
            // 存储歌单信息
            var tempList = {
                id: lid,    // 列表的网易云 id
                name: pl.name || "歌单",   // 列表名字
                cover: pl.coverImgUrl || "",   // 列表封面
                creatorName: creatorNick,   // 列表创建者名字
                creatorAvatar: creatorAvatar,   // 列表创建者头像
                item: []
            };
            
            if(tempList.cover !== '') {
                tempList.cover = tempList.cover.replace(/^http:\/\//i, 'https://') + "?param=200y200";
            } else {
                tempList.cover = (musicList[id] && musicList[id].cover) ? musicList[id].cover : "images/player_cover.png";
            }
            
            var tracks = (pl.tracks && Array.isArray(pl.tracks)) ? pl.tracks : [];
            for (var i = 0; i < tracks.length; i++) {
                var t = tracks[i];
                var artName = (t.ar && t.ar[0] && t.ar[0].name) ? t.ar[0].name : ((t.artists && t.artists[0] && t.artists[0].name) ? t.artists[0].name : "未知歌手");
                var albName = (t.al && t.al.name) ? t.al.name : ((t.album && t.album.name) ? t.album.name : "未知专辑");
                var picUrl = (t.al && t.al.picUrl) ? t.al.picUrl : ((t.album && t.album.picUrl) ? t.album.picUrl : "");
                if(picUrl && typeof picUrl === 'string') {
                    picUrl = picUrl.replace(/^http:\/\//i, 'https://');
                }
                tempList.item[i] =  {
                    id: t.id,  // 音乐ID
                    name: t.name || "未知歌曲",  // 音乐名字
                    artist: artName, // 艺术家名字
                    album: albName,    // 专辑名字
                    source: t.source || "netease",     // 音乐来源（支持 qq / kugou / netease）
                    url_id: t.url_id || t.id,  // 链接ID
                    pic_id: t.pic_id || null,  // 封面ID
                    lyric_id: t.lyric_id || t.id,  // 歌词ID
                    pic: picUrl ? (picUrl.indexOf('?') > 0 ? picUrl : (picUrl + "?param=300y300")) : "",    // 专辑图片
                    url: null   // mp3链接
                };
            }
            
            // 歌单用户 id 不能丢
            if(musicList[id] && musicList[id].creatorID) {
                tempList.creatorID = musicList[id].creatorID;
                if(musicList[id].creatorID === rem.uid) {   // 是当前登录用户的歌单，要保存到缓存中
                    var tmpUlist = playerReaddata('ulist');    // 读取本地记录的用户歌单
                    if(tmpUlist) {  // 读取到了
                        for(i=0; i<tmpUlist.length; i++) {  // 匹配歌单
                            if(tmpUlist[i].id == lid) {
                                tmpUlist[i] = tempList; // 保存歌单中的歌曲
                                playerSavedata('ulist', tmpUlist);  // 保存
                                break;
                            }
                        }
                    }
                }
            }
            
            // 存储列表信息
            musicList[id] = tempList;
            
            // 首页显示默认列表
            if(id == mkPlayer.defaultlist) loadList(id);
            if(callback) callback(id);    // 调用回调函数
            
            // 改变前端列表
            $(".sheet-item[data-no='" + id + "'] .sheet-cover").attr('src', tempList.cover);    // 专辑封面
            $(".sheet-item[data-no='" + id + "'] .sheet-name").html(tempList.name);     // 专辑名字
            
            // 调试信息输出
            if(mkPlayer.debug) {
                console.debug("歌单 [" +tempList.name+ "] 中的音乐获取成功");
            }
        },   //success
        error: function(XMLHttpRequest, textStatus, errorThrown) {
            layer.msg('歌单读取失败 - ' + XMLHttpRequest.status);
            console.error(XMLHttpRequest + textStatus + errorThrown);
            $(".sheet-item[data-no='" + id + "'] .sheet-name").html('<span style="color: #EA8383">读取失败</span>');     // 专辑名字
        }   // error  
    });//ajax
}

// ajax加载歌词
// 参数：音乐ID，回调函数
function ajaxLyric(music, callback) {
    lyricTip('歌词加载中...');
    
    if(!music.lyric_id) callback('');  // 没有歌词ID，直接返回
    
    $.ajax({
        type: mkPlayer.method,
        url: mkPlayer.api,
        data: "types=lyric&id=" + music.lyric_id + "&source=" + music.source + "&_t=" + new Date().getTime(),
        dataType : (mkPlayer.method === "POST" ? "json" : "jsonp"),
        success: function(jsonData){
            // 调试信息输出
            if (mkPlayer.debug) {
                console.debug("歌词获取成功");
            }
            
            if (jsonData.lyric) {
                callback(jsonData.lyric, music.lyric_id);    // 回调函数
            } else {
                callback('', music.lyric_id);    // 回调函数
            }
        },   //success
        error: function(XMLHttpRequest, textStatus, errorThrown) {
            layer.msg('歌词读取失败 - ' + XMLHttpRequest.status);
            console.error(XMLHttpRequest + textStatus + errorThrown);
            callback('', music.lyric_id);    // 回调函数
        }   // error   
    });//ajax
}


// ajax加载用户的播放列表
// 参数 用户的网易云 id
function ajaxUserList(uid)
{
    var tmpLoading = layer.msg('加载中...', {icon: 16,shade: 0.01});
    $.ajax({
        type: mkPlayer.method, 
        url: mkPlayer.api, 
        data: "types=userlist&uid=" + uid + "&_t=" + new Date().getTime(),
        dataType : (mkPlayer.method === "POST" ? "json" : "jsonp"),
        complete: function(XMLHttpRequest, textStatus) {
            if(tmpLoading) layer.close(tmpLoading);    // 关闭加载中动画
        },  // complete
        success: function(jsonData){
            if(!jsonData || jsonData.code == "-1" || jsonData.code == 400 || !jsonData.playlist){
                layer.msg('用户 uid 输入有误');
                return false;
            }
            
            if(jsonData.playlist.length === 0 || typeof(jsonData.playlist.length) === "undefined")
            {
                layer.msg('没找到用户 ' + uid + ' 的歌单');
                return false;
            }else{
                var tempList,userList = [];
                $("#sheet-bar").remove();   // 移除登陆条
                rem.uid = uid;  // 记录已同步用户 uid
                rem.uname = jsonData.playlist[0].creator.nickname;  // 第一个列表(喜欢列表)的创建者即用户昵称
                layer.msg('欢迎您 '+rem.uname);
                // 记录登录用户
                playerSavedata('uid', rem.uid);
                playerSavedata('uname', rem.uname);
                
                for (var i = 0; i < jsonData.playlist.length; i++)
                {
                    // 获取歌单信息
                    tempList = {
                        id: jsonData.playlist[i].id,    // 列表的网易云 id
                        name: jsonData.playlist[i].name,   // 列表名字
                        cover: jsonData.playlist[i].coverImgUrl  + "?param=200y200",   // 列表封面
                        creatorID: uid,   // 列表创建者id
                        creatorName: jsonData.playlist[i].creator.nickname,   // 列表创建者名字
                        creatorAvatar: jsonData.playlist[i].creator.avatarUrl,   // 列表创建者头像
                        item: []
                    };
                    // 存储并显示播放列表
                    addSheet(musicList.push(tempList) - 1, tempList.name, tempList.cover);
                    userList.push(tempList);
                }
                playerSavedata('ulist', userList);
                // 显示退出登录的提示条
                sheetBar();
            }
            // 调试信息输出
            if(mkPlayer.debug) {
                console.debug("用户歌单获取成功 [用户网易云ID：" + uid + "]");
            }
        },   //success
        error: function(XMLHttpRequest, textStatus, errorThrown) {
            layer.msg('歌单同步失败 - ' + XMLHttpRequest.status);
            console.error(XMLHttpRequest + textStatus + errorThrown);
        }   // error
    });//ajax
    return true;
}
