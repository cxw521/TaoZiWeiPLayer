/**************************************************
 * MKOnlinePlayer v2.2
 * 封装函数及UI交互模块
 * 编写：mengkun(http://mkblog.cn)
 * 时间：2017-3-26
 *************************************************/
// 判断是否是移动设备
var isMobile = {  
    Android: function() {  
        return navigator.userAgent.match(/Android/i) ? true : false;  
    },  
    BlackBerry: function() {  
        return navigator.userAgent.match(/BlackBerry/i) ? true : false;  
    },  
    iOS: function() {  
        return navigator.userAgent.match(/iPhone|iPad|iPod/i) ? true : false;  
    },  
    Windows: function() {  
        return navigator.userAgent.match(/IEMobile/i) ? true : false;  
    },  
    any: function() {
        return (isMobile.Android() || isMobile.BlackBerry() || isMobile.iOS() || isMobile.Windows());  
    }
};

$(function(){
    if(mkPlayer.debug) {
        console.warn('播放器调试模式已开启，正常使用时请在 js/player.js 中按说明关闭调试模式');
    }
    
    rem.isMobile = isMobile.any();

    // 未播放时背景：每次打开从 wallpaper.taoziwei.com「动漫卡通」分类随机取一张（失败则回退本地 3 张默认图）
    (function(){
        var LOCAL_BG = ['mm-bg-1.jpg', 'mm-bg-2.jpg', 'mm-bg-3.jpg'];
        var el = document.getElementById('blur-img');
        if (!el) return;
        var root = location.pathname.replace(/[^\/]*$/, '');
        function apply(url) { el.style.setProperty('--idle-bg', 'url("' + url + '")'); }
        function localRandom() { apply(root + 'images/' + LOCAL_BG[Math.floor(Math.random() * LOCAL_BG.length)]); }
        localRandom(); // 先给一张本地兜底，避免空白
        try {
            var start = Math.floor(Math.random() * 9990);   // 动漫卡通分类共 10000 张，随机位置
            var xhr = new XMLHttpRequest();
            xhr.open('GET', 'https://wallpaper.taoziwei.com/api/?cid=26&start=' + start + '&count=1', true);
            xhr.timeout = 8000;
            xhr.onload = function () {
                try {
                    var d = JSON.parse(xhr.responseText);
                    var u = d && d.data && d.data[0] && d.data[0].url;
                    if (u) { apply(u.replace('http://', 'https://')); return; }  // 360 原图即 2560x1440，做模糊背景足够清晰
                } catch (e) {}
                localRandom();
            };
            xhr.onerror = xhr.ontimeout = localRandom;
            xhr.send();
        } catch (e) { localRandom(); }
    })();

    initProgress();     // 初始化音量条、进度条（进度条初始化要在 Audio 前，别问我为什么……）
    initAudio();    // 初始化 audio 标签，事件绑定
    
    
    if(rem.isMobile) {  // 加了滚动条插件和没加滚动条插件所操作的对象是不一样的
        rem.sheetList = $("#sheet");
        rem.mainList = $("#main-list");
    } else {
        // 滚动条初始化(只在非移动端启用滚动条控件)
        // 注意：mCS 会根据 theme 名自动开启 autoHideScrollbar（minimal 就在名单里），
        // 这导致面板默认 opacity:0、hover 时 fade-in（200ms ease），鼠标在面板边缘反复进出
        // 就会产生"闪屏"感。这里显式关掉 autoHide，滚动条常驻、统一淡入淡出过渡被关。
        $("#main-list,#sheet,#user-sheet,#search-result,#toplist-panel").mCustomScrollbar({
            theme:"minimal",
            autoHideScrollbar: false,
            advanced:{
                updateOnContentResize: true // 数据更新后自动刷新滚动条
            }
        });
        
        rem.sheetList = $("#sheet .mCSB_container");
        rem.mainList = $("#main-list .mCSB_container");  
    }
    
    addListhead();  // 列表头
    addListbar("loading");  // 列表加载中
    
    // 顶部按钮点击处理
    $(".btn").click(function(){
        switch($(this).data("action")) {
            case "player":    // 播放器
                dataBox("player");
            break;
            case "search":  // 搜索
                searchBox();
            break;
            
            case "playing": // 正在播放
                loadList(1); // 显示正在播放列表
            break;
            
            case "sheet":   // 播放列表
                dataBox("sheet");    // 在主界面显示出音乐专辑
            break;
            
            case "toplist":  // 推荐
                renderToplist();
                dataBox("toplist");
            break;
            
            case "user-sheet":  // 我的歌单
                if(!playerReaddata('uid')) {
                    layer.msg('请先登录');
                    showLoginBox();
                    return false;
                }
                renderUserSheet();
                dataBox("user-sheet");
            break;
        }
    });
    
    // 移动端播放器全屏页返回按钮
    $(document).on("click", "#player-close", function() {
        dataBox('list');
    });
    
    // 移动端点击底部歌曲信息区打开全屏播放器
    $(document).on("click", ".play-info", function(e) {
        if(rem.isMobile) {
            dataBox('player');
        }
    });
    
    // 搜索输入框回车提交
    $(document).on("keydown", "#search-input", function(e) {
        if(e.keyCode === 13) {
            e.preventDefault();
            searchSubmit();
        }
    });
    
    // 点击热搜词搜索
    $(document).on("click", ".search-hot-item", function() {
        var word = $(this).data("word");
        if(!word) return false;
        $("#search-input").val(word);
        searchSubmit();
    });
    
    // 列表项双击播放
    $(".music-list").on("dblclick",".list-item", function() {
        var num = parseInt($(this).data("no"));
        if(isNaN(num)) return false;
        listClick(num);
    });
    
    // 移动端列表项单击播放
    $(".music-list").on("click",".list-item", function() {
        if(rem.isMobile) {
            var num = parseInt($(this).data("no"));
            if(isNaN(num)) return false;
            listClick(num);
        }
    });
    
    // 小屏幕点击右侧小点查看歌曲详细信息
    $(".music-list").on("click",".list-mobile-menu", function() {
        var num = parseInt($(this).parent().data("no"));
        musicInfo(rem.dislist, num);
        return false;
    });
    
    // 列表鼠标移过显示对应的操作按钮
    $(".music-list").on("mousemove",".list-item", function() {
        var num = parseInt($(this).data("no"));
        if(isNaN(num)) return false;
        // 还没有追加菜单则加上菜单
        if(!$(this).data("loadmenu")) {
            var target = $(this).find(".music-name");
            var html = '<span class="music-name-cult">' + 
            target.html() + 
            '</span>' +
            '<div class="list-menu" data-no="' + num + '">' +
                '<span class="list-icon icon-play" data-function="play" title="点击播放这首歌"></span>' +
                '<span class="list-icon icon-download" data-function="download" title="点击下载这首歌"></span>' +
                '<span class="list-icon icon-share" data-function="share" title="点击分享这首歌"></span>' +
            '</div>';
            target.html(html);
            $(this).data("loadmenu", true);
        }
    });
    
    // 列表中的菜单点击
    $(".music-list").on("click",".icon-play,.icon-download,.icon-share", function() {
        var num = parseInt($(this).parent().data("no"));
        if(isNaN(num)) return false;
        switch($(this).data("function")) {
            case "play":    // 播放
                listClick(num);     // 调用列表点击处理函数
            break;
            case "download":    // 下载
                ajaxUrl(musicList[rem.dislist].item[num], download);
            break;
            case "share":   // 分享
                // ajax 请求数据
                ajaxUrl(musicList[rem.dislist].item[num], ajaxShare);
            break;
        }
        return true;
    });
    
    // 点击加载更多
    $(".music-list").on("click",".list-loadmore", function() {
        $(".list-loadmore").removeClass('list-loadmore');
        $(".list-loadmore").html('加载中...');
        ajaxSearch();
    });
    
    // 点击专辑显示专辑歌曲
    $("#sheet").on("click",".sheet-cover,.sheet-name", function() {
        var num = parseInt($(this).parent().data("no"));
        // 是用户列表，但是还没有加载数据
        if(musicList[num].item.length === 0 && musicList[num].creatorID) {
            layer.msg('列表读取中...', {icon: 16,shade: 0.01,time: 500}); // 0代表加载的风格，支持0-2
            // ajax加载数据
            ajaxPlayList(musicList[num].id, num, loadList);
            return true;
        }
        loadList(num);
    });
    
    // 我的歌单视图：点击歌单卡片加载歌曲
    $("#user-sheet").on("click",".sheet-cover,.sheet-name", function() {
        var num = parseInt($(this).parent().data("no"));
        if(musicList[num].item.length === 0 && musicList[num].creatorID) {
            layer.msg('列表读取中...', {icon: 16,shade: 0.01,time: 500});
            ajaxPlayList(musicList[num].id, num, loadList);
            return true;
        }
        loadList(num);
    });
    
    // 推荐视图：点击榜单/歌单卡片加载歌曲
    $("#toplist-panel").on("click",".sheet-cover,.sheet-name", function() {
        var index = parseInt($(this).parent().data("index"));
        var d = topListData[index];
        if(!d) return false;
        loadToplistSheet(d.id, d.name, d.cover);
    });
    
    // 点击登录
    $(document).on("click",".login-in", function() {
        showLoginBox();
    });
    
    // 点击用户信息切换下拉菜单
    $(document).on("click",".user-info", function(e) {
        e.stopPropagation();
        $(".user-menu-wrap").toggleClass("menu-open");
    });
    
    // 点击空白处关闭下拉菜单
    $(document).on("click", function(e) {
        if(!$(e.target).closest(".user-menu-wrap").length) {
            $(".user-menu-wrap").removeClass("menu-open");
        }
    });
    
    // 菜单项：我的歌单
    $(document).on("click",".menu-item[data-action='myplaylist']", function() {
        $(".user-menu-wrap").removeClass("menu-open");
        renderUserSheet();
        dataBox("user-sheet");
    });
    
    // 菜单项：刷新歌单
    $(document).on("click",".menu-item[data-action='refresh']", function() {
        $(".user-menu-wrap").removeClass("menu-open");
        playerSavedata('ulist', '');
        layer.msg('刷新歌单');
        clearUserlist();
    });
    
    // 菜单项：退出登录
    $(document).on("click",".menu-item[data-action='logout']", function() {
        $(".user-menu-wrap").removeClass("menu-open");
        layer.confirm('确定退出当前用户吗？', {title: '退出', btn: ['退出', '取消']}, function(index) {
            layer.close(index);
            playerSavedata('uid', '');
            playerSavedata('ulist', '');
            playerSavedata('uavatar', '');
            layer.msg('已退出');
            clearUserlist();
        });
    });
    
    // 播放、暂停按钮的处理
    $("#music-info").click(function(){
        if(rem.playid === undefined) {
            layer.msg('请先播放歌曲');
            return false;
        }
        
        musicInfo(rem.playlist, rem.playid);
    });
    
    // 播放、暂停按钮的处理
    $(".btn-play").click(function(){
        pause();
    });
    
    // 上一首歌
    $(".btn-prev").click(function(){
        prevMusic();
    });
    
    // 下一首
    $(".btn-next").click(function(){
        nextMusic();
    });
    
    // 静音按钮点击事件
    $(".btn-quiet").click(function(){
        var oldVol;     // 之前的音量值
        if($(this).is('.btn-state-quiet')) {
            oldVol = $(this).data("volume");
            oldVol = oldVol? oldVol: (rem.isMobile? 1: mkPlayer.volume);  // 没找到记录的音量，则重置为默认音量
            $(this).removeClass("btn-state-quiet");     // 取消静音
        } else {
            oldVol = volume_bar.percent;
            $(this).addClass("btn-state-quiet");        // 开启静音
            $(this).data("volume", oldVol); // 记录当前音量值
            oldVol = 0;
        }
        playerSavedata('volume', oldVol); // 存储音量信息
        volume_bar.goto(oldVol);    // 刷新音量显示
        if(rem.audio[0] !== undefined) rem.audio[0].volume = oldVol;  // 应用音量
    });
    
    if((mkPlayer.coverbg === true && !rem.isMobile) || (mkPlayer.mcoverbg === true && rem.isMobile)) { // 开启了封面背景
    
        if(rem.isMobile) {  // 移动端采用另一种模糊方案
            $('#blur-img').html('<div class="blured-img" id="mobile-blur"></div><div class="blur-mask mobile-mask"></div>');
        } else {
            // 背景图片初始化
            $('#blur-img').backgroundBlur({
                // imageURL : '', // URL to the image that will be used for blurring
                blurAmount : 50, // 模糊度
                imageClass : 'blured-img', // 背景区应用样式
                overlayClass : 'blur-mask', // 覆盖背景区class，可用于遮罩或额外的效果
                // duration: 0, // 图片淡出时间
                endOpacity : 1 // 图像最终的不透明度
            });
        }
        
        $('.blur-mask').fadeIn(1000);   // 遮罩层淡出
    }
    
    // 图片加载失败处理
    $('img').error(function(){
        $(this).attr('src', 'images/player_cover.png');
    });
    
    // 初始化播放列表
    initList();

    // 初始化底部信息为欢迎语
    updatePlayInfo(null);
});

// 展现系统列表中任意首歌的歌曲信息
function musicInfo(list, index) {
    var music = musicList[list].item[index];
    var tempStr = '<span class="info-title">歌名：</span>' + music.name + 
    '<br><span class="info-title">歌手：</span>' + music.artist + 
    '<br><span class="info-title">专辑：</span>' + music.album;
    
    if(list == rem.playlist && index == rem.playid) {   // 当前正在播放这首歌，那么还可以顺便获取一下时长。。
        tempStr += '<br><span class="info-title">时长：</span>' + formatTime(rem.audio[0].duration);
    }
    
    tempStr += '<br><span class="info-title">操作：</span>' + 
    '<span class="info-btn" onclick="thisDownload(this)" data-list="' + list + '" data-index="' + index + '">下载</span>' + 
    '<span style="margin-left: 10px" class="info-btn" onclick="thisShare(this)" data-list="' + list + '" data-index="' + index + '">外链</span>';
    
    layer.open({
        type: 0,
        shade: false,
        title: false, //不显示标题
        btn: false,
        content: tempStr
    });
    
    if(mkPlayer.debug) {
        console.info('id: "' + music.id + '",\n' + 
        'name: "' + music.name + '",\n' +
        'artist: "' + music.artist + '",\n' +
        'album: "' + music.album + '",\n' +
        'source: "' + music.source + '",\n' +
        'url_id: "' + music.url_id + '",\n' + 
        'pic_id: "' + music.pic_id + '",\n' + 
        'lyric_id: "' + music.lyric_id + '",\n' + 
        'pic: "' + music.pic + '",\n' +
        'url: "' + music.url + '"');
    }
}

// 打开搜索面板
function searchBox() {
    dataBox("search-panel");
    if(rem.source) $("#search-source").val(rem.source);
    ajaxSearchHot();
    $("#search-input").focus();
}

// 搜索提交
function searchSubmit() {
    var wd = $("#search-input").val();
    if(!wd) {
        layer.msg('搜索内容不能为空', {anim:6, offset: 't'});
        $("#search-input").focus();
        return false;
    }
    var src = $("#search-source").val();
    if(src) rem.source = src;
    
    rem.loadPage = 1;   // 已加载页数复位
    rem.wd = wd;    // 搜索词
    ajaxSearch();   // 加载搜索结果
    return false;
}

// 下载正在播放的这首歌
function thisDownload(obj) {
    ajaxUrl(musicList[$(obj).data("list")].item[$(obj).data("index")], download);
}

// 分享正在播放的这首歌
function thisShare(obj) {
    ajaxUrl(musicList[$(obj).data("list")].item[$(obj).data("index")], ajaxShare);
}

// 下载歌曲
// 参数：包含歌曲信息的数组
function download(music) {
    var a = $('<a id="tmp-down" href="' + music.url + '" download="' + music.name + ' - ' + music.artist + '.mp3" target="_blank"></a>').appendTo('body');
    a[0].click();
    a.remove();
}

// 获取外链的ajax回调函数
// 参数：包含音乐信息的数组
function ajaxShare(music) {
    var tmpHtml = '<p>' + music.artist + ' - ' + music.name + ' 的外链地址为：</p>' + 
    '<input class="share-url" onmouseover="this.focus();this.select()" value="' + music.url + '">';
    
    if(music.source != "netease" && music.source != "xiami") {
        tmpHtml += '<p class="share-tips">* 当前音乐源歌曲链接有效期较短，不建议作外链使用</p>'
    }
    
    layer.open({
        title: '歌曲外链分享'
        ,content: tmpHtml
    });
}

// 改变右侧封面图像
// 新的图像地址
function changeCover(music) {
    var img = music.pic;    // 获取歌曲封面
    
    if(!img) {  // 封面为空
        ajaxPic(music, changeCover);    // 获取歌曲封面图
        img = "err";    // 暂时用无图像占个位...
    }
    
    if(img == "err") img = "images/player_cover.png";
    
    var animate = false,imgload = false;
    
    $("#music-cover").attr("src", img);     // 改变右侧封面
    $(".sheet-item[data-no='1'] .sheet-cover").attr('src', img);    // 改变正在播放列表的图像
    
    if(img == "err") img = "";  // 背景为空
    if((mkPlayer.coverbg === true && !rem.isMobile) || (mkPlayer.mcoverbg === true && rem.isMobile)) { // 开启了封面背景
        $("#music-cover").load(function(){
            if(animate) {   // 渐变动画也已完成
                if(rem.isMobile) {  // 移动端禁用动画，节约内存
                    $("#mobile-blur").css('background-image', 'url("' + img + '")');
                } else {   
                    $("#blur-img").backgroundBlur(img);    // 替换图像并淡出
                }
                $("#blur-img").animate({opacity:"1"}, 2000); // 背景更换特效
            } else {
                imgload = true;     // 告诉下面的函数，图片已准备好
            }
            
        });
        
        // 渐变动画
        $("#blur-img").animate({opacity: "0.2"}, 1000, function(){
            if(imgload) {   // 如果图片已经加载好了
                if(rem.isMobile) {
                    $("#mobile-blur").css('background-image', 'url("' + img + '")');
                } else {
                    $("#blur-img").backgroundBlur(img);    // 替换图像并淡出
                }
                
                $("#blur-img").animate({opacity:"1"}, 2000); // 背景更换特效
            } else {
                animate = true;     // 等待图像加载完
            }
        });
    }
}


// 向列表中载入某个播放列表
function loadList(list) {
    if(musicList[list].isloading === true) {
        layer.msg('列表读取中...', {icon: 16,shade: 0.01,time: 500});
        return true;
    }
    
    rem.dislist = list;     // 记录当前显示的列表
    
    dataBox("list");    // 在主界面显示出播放列表
    
    // 调试信息输出
    if(mkPlayer.debug) {
        if(musicList[list].id) {
            console.log('加载播放列表 ' + list + ' - ' + musicList[list].name + '\n' +
            'id: ' + musicList[list].id + ',\n' +
            'name: "' + musicList[list].name + '",\n' +
            'cover: "' + musicList[list].cover + '",\n' +
            'item: []');
        } else {
            console.log('加载播放列表 ' + list + ' - ' + musicList[list].name);
        }
    }
    
    rem.mainList.html('');   // 清空列表中原有的元素
    addListhead();      // 向列表中加入列表头
    // 逐项添加数据
    for(var i=0; i<musicList[list].item.length; i++) {
        var tmpMusic = musicList[list].item[i];
        
        addItem(i + 1, tmpMusic.name, tmpMusic.artist, tmpMusic.album);
        
        // 只有网易云和虾米音乐源的歌曲进行链接记录(其它音乐链接均有有效期限制,重新显示列表时清空处理)
        if(tmpMusic.source != "netease" && tmpMusic.source != "xiami") tmpMusic.url = "";
    }
    if(i == 0) {
        addListbar("nodata");   // 列表中没有数据
    } else {
        if(list == 1 || list == 2) {    // 历史记录和正在播放列表允许清空
            addListbar("clear");    // 清空列表
        }
        
        if(rem.playlist === undefined) {
            // 未曾播放过
            if(mkPlayer.autoplay == true) pause();  // 设置了自动播放，则自动播放
        } else {
            refreshList();  // 刷新列表，添加正在播放样式
        }
    }
    
    listToTop();    // 播放列表滚动到顶部
}

// 播放列表滚动到顶部
// 搜索结果渲染目标容器
function searchTarget() {
    if(rem.isMobile) return $("#search-result");
    return $("#search-result .mCSB_container");
}

function listToTop(selector) {
    selector = selector || "#main-list";
    if(rem.isMobile) {
        $(selector).animate({scrollTop: 0}, 200);
    } else {
        $(selector).mCustomScrollbar("scrollTo", 0, "top");
    }
}

// 向列表中加入列表头
function addListhead(target) {
    if(!target) target = rem.mainList;
    var html = '<div class="list-item list-head">' +
    '    <span class="music-album">' +
    '        专辑' +
    '    </span>' +
    '    <span class="auth-name">' +
    '        歌手' +
    '    </span>' +
    '    <span class="music-name">' +
    '        歌曲' +
    '    </span>' +
    '</div>';
    target.append(html);
}

// 列表中新增一项
// 参数：编号、名字、歌手、专辑
function addItem(no, name, auth, album, target) {
    if(!target) target = rem.mainList;
    var html = '<div class="list-item" data-no="' + (no - 1) + '">' +
    '    <span class="list-num">' + no + '</span>' +
    '    <span class="list-mobile-menu"></span>' +
    '    <span class="music-album">' + album + '</span>' +
    '    <span class="auth-name">' + auth + '</span>' +
    '    <span class="music-name">' + name + '</span>' +
    '</div>'; 
    target.append(html);
}

// 加载列表中的提示条
// 参数：类型（more、nomore、loading、nodata、clear）
function addListbar(types, target) {
    if(!target) target = rem.mainList;
    var html
    switch(types) {
        case "more":    // 还可以加载更多
            html = '<div class="list-item text-center list-loadmore list-clickable" title="点击加载更多数据" id="list-foot">点击加载更多...</div>';
        break;
        
        case "nomore":  // 数据加载完了
            html = '<div class="list-item text-center" id="list-foot">全都加载完了</div>';
        break;
        
        case "loading": // 加载中
            html = '<div class="list-item text-center" id="list-foot">播放列表加载中...</div>';
        break;
        
        case "nodata":  // 列表中没有内容
            html = '<div class="list-item text-center" id="list-foot">可能是个假列表，什么也没有</div>';
        break;
        
        case "clear":   // 清空列表
            html = '<div class="list-item text-center list-clickable" id="list-foot" onclick="clearDislist();">清空列表</div>';
        break;
    }
    target.append(html);
}

// 将时间格式化为 00:00 的格式
// 参数：原始时间
function formatTime(time){    
	var hour,minute,second;
	hour = String(parseInt(time/3600,10));
	if(hour.length == 1) hour='0' + hour;
	
	minute=String(parseInt((time%3600)/60,10));
	if(minute.length == 1) minute='0'+minute;
	
	second=String(parseInt(time%60,10));
	if(second.length == 1) second='0'+second;
	
	if(hour > 0) {
	    return hour + ":" + minute + ":" + second;
	} else {
	    return minute + ":" + second;
	}
}

// url编码
// 输入参数：待编码的字符串
function urlEncode(String) {
    return encodeURIComponent(String).replace(/'/g,"%27").replace(/"/g,"%22");	
}

// 在 ajax 获取了音乐的信息后再进行更新
// 参数：要进行更新的音乐
function updateMinfo(music) {
    // 不含有 id 的歌曲无法更新
    if(!music.id) return false;
    
    // 循环查找播放列表并更新信息
    for(var i=0; i<musicList.length; i++) {
        for(var j=0; j<musicList[i].item.length; j++) {
            // ID 对上了，那就更新信息
            if(musicList[i].item[j].id == music.id && musicList[i].item[j].source == music.source) {
                musicList[i].item[j] = music;   // 更新音乐信息
                j = musicList[i].item.length;   // 一个列表中只找一首，找到了就跳出
            }
        }
    }
}

// 刷新当前显示的列表，如果有正在播放则添加样式
function refreshList() {
    // 还没播放过，不用对比了
    if(rem.playlist === undefined) return true;
    
    $(".list-playing").removeClass("list-playing");        // 移除其它的正在播放
    
    if(rem.paused !== true) {   // 没有暂停
        for(var i=0; i<musicList[rem.dislist].item.length; i++) {
            // 与正在播放的歌曲 id 相同
            if((musicList[rem.dislist].item[i].id !== undefined) && 
              (musicList[rem.dislist].item[i].id == musicList[1].item[rem.playid].id) && 
              (musicList[rem.dislist].item[i].source == musicList[1].item[rem.playid].source)) {
                $(".list-item[data-no='" + i + "']").addClass("list-playing");  // 添加正在播放样式
                // $(".list-item:eq(" + (i + 1) + ")").addClass("list-playing");  // 添加正在播放样式
                return true;    // 一般列表中只有一首，找到了赶紧跳出
            }
        }
    }
    
}
// 添加一个歌单
// 参数：编号、歌单名字、歌单封面
function addSheet(no, name, cover) {
    if(!cover) cover = "images/player_cover.png";
    if(!name) name = "读取中...";
    
    var html = '<div class="sheet-item" data-no="' + no + '">' +
    '    <img class="sheet-cover" src="' +cover+ '">' +
    '    <p class="sheet-name">' +name+ '</p>' +
    '</div>'; 
    rem.sheetList.append(html);
}
// 清空歌单显示
function clearSheet() {
    rem.sheetList.html('');
}

// 渲染"我的歌单"视图（参考 Vue-mmPlayer userList 页面）
function renderUserSheet() {
    var $box = $("#user-sheet");
    
    if(!rem.uid) {
        $box.html('<div class="sheet-empty">啥也没有哦，快去登录看看吧！</div>');
        return true;
    }
    
    var avatar = rem.uavatar || 'images/player_cover.png';
    var html = '<div class="user-sheet-head">' +
        '<img class="user-sheet-avatar" src="' + avatar + '">' +
        '<span class="user-sheet-name">' + (rem.uname || '我的歌单') + '</span>' +
        '<span class="user-sheet-uid">UID: ' + rem.uid + '</span>' +
        '</div>';
    
    var count = 0;
    for(var i=1; i<musicList.length; i++) {
        if(musicList[i].creatorID !== undefined && musicList[i].creatorID == rem.uid) {
            html += '<div class="sheet-item" data-no="' + i + '" title="' + musicList[i].name + '">' +
                '<img class="sheet-cover" src="' + (musicList[i].cover || 'images/player_cover.png') + '">' +
                '<p class="sheet-name">' + htmlEncode(musicList[i].name) + '</p>' +
                '</div>';
            count++;
        }
    }
    
    if(count === 0) {
        html += '<div class="sheet-empty">啥也没有哦，快去登录看看吧！</div>';
    }
    
    $box.html(html);
    // 注意：不要在这里调 initBoxScroll —— 此时 #user-sheet 还是隐藏(display:none)，
    // 且 dataBox("user-sheet") 紧接着会再调一次 initBoxScroll。双重 init 会把已包好的
    // .mCustomScrollBox 子节点(含歌单内容)一并删掉，导致面板空白。滚动条交给 dataBox 在
    // 面板可见后再初始化即可。
    return true;
}

// 渲染"推荐"视图（参考 Vue-mmPlayer topList 页面）
// 云音乐特色榜 + 热门歌单
var topListData = [];

function renderToplist() {
    var $box = $("#toplist-panel");
    $box.html('<div class="sheet-empty">推荐加载中...</div>');
    
    ajaxToplist(function(list, hot) {
        topListData = [];
        var html = '';
        
        // 云音乐特色榜
        html += '<div class="toplist-head">云音乐特色榜</div>';
        html += '<div class="toplist-content">';
        for(var i=0; i<list.length; i++) {
            topListData.push(list[i]);
            html += '<div class="sheet-item toplist-item" data-index="' + (topListData.length - 1) + '" title="' + list[i].name + '">' +
                '<img class="sheet-cover" src="' + (list[i].cover || 'images/player_cover.png') + '">' +
                '<p class="sheet-name">' + htmlEncode(list[i].name) + '</p>' +
                '</div>';
        }
        html += '</div>';
        
        // 热门歌单
        html += '<div class="toplist-head">热门歌单</div>';
        html += '<div class="toplist-content">';
        for(var j=0; j<hot.length; j++) {
            topListData.push({id: hot[j].id, name: hot[j].name, cover: hot[j].picUrl});
            html += '<div class="sheet-item toplist-item" data-index="' + (topListData.length - 1) + '" title="' + hot[j].name + '">' +
                '<img class="sheet-cover" src="' + (hot[j].picUrl || 'images/player_cover.png') + '">' +
                '<p class="sheet-name">' + htmlEncode(hot[j].name) + '</p>' +
                '</div>';
        }
        html += '</div>';
        
        if(html.indexOf('toplist-item') === -1) {
            html = '<div class="sheet-empty">推荐获取失败</div>';
        }
        
        $box.html(html);
        if(!rem.isMobile) initBoxScroll("toplist-panel");
    });
}

// 点击推荐歌单，加入播放列表并加载
function loadToplistSheet(lid, name, cover) {
    if(!lid) return false;
    var idx = musicList.length;
    musicList.push({id: lid, name: name, cover: cover, item: []});
    layer.msg('列表读取中...', {icon: 16, shade: 0.01, time: 500});
    ajaxPlayList(lid, idx, loadList);
    return true;
}

// HTML 转义（防止歌单名含特殊字符破坏页面）
function htmlEncode(s) {
    if(s === undefined || s === null) return '';
    return $('<span>').text(String(s)).html();
}

// 右上角登录按钮渲染
function sheetBar() {
    var barHtml;
    if(playerReaddata('uid')) {
        var avatar = playerReaddata('uavatar') || 'images/player_cover.png';
        barHtml = '<div class="user-menu-wrap">' +
            '<span class="user-info" title="点击打开用户菜单"><img class="login-avatar" src="' + avatar + '"><span class="login-username">' + (rem.uname || '已登录') + '</span><i class="menu-arrow">&#9662;</i></span>' +
            '<ul class="user-menu">' +
            '    <li class="menu-item" data-action="myplaylist">我的歌单</li>' +
            '    <li class="menu-item" data-action="refresh">刷新歌单</li>' +
            '    <li class="menu-item menu-item-danger" data-action="logout">退出登录</li>' +
            '</ul>' +
        '</div>';
    } else {
        barHtml = '<span class="login-btn login-in">登录</span>';
    }
    $('#login-bar').html(barHtml);
}

// 登录对话框
function showLoginBox() {
    layer.open({
        type: 1,
        title: '登录',
        area: ['380px', 'auto'],
        shade: 0.5,
        content: '<div class="mm-login-box">' +
            '<input type="tel" inputmode="numeric" pattern="[0-9]*" id="login-uid" class="mm-login-input" placeholder="请输入您的网易云 UID" autofocus>' +
            '<p class="mm-login-tip">不知道怎么获取？<a class="mm-login-help">点击查看帮助</a></p>' +
        '</div>',
        btn: ['登录', '关闭'],
        yes: function(index) {
            var val = $('#login-uid').val();
            if(val === '' || isNaN(val)) {
                layer.msg('UID 只能是数字', {anim: 6});
                return false;
            }
            layer.close(index);
            ajaxUserList(val);
        }
    });
    
    // 输入框回车提交
    $('#login-uid').off('keydown').on('keydown', function(e) {
        if(e.keyCode === 13) {
            e.preventDefault();
            $('.layui-layer-btn0').click();
        }
    });
    
    // 帮助链接
    $('.mm-login-help').off('click').on('click', function() {
        layer.closeAll('page');
        showLoginHelp();
    });
}

// 登录帮助对话框
function showLoginHelp() {
    layer.open({
        title: '登录帮助',
        area: ['400px', 'auto'],
        btn: ['去登录', '关闭'],
        yes: function(index) {
            layer.close(index);
            showLoginBox();
        },
        content:
        '1、首先<a href="https://music.163.com/" target="_blank">点我(https://music.163.com/)</a>打开网易云音乐官网<br>' +
        '2、然后点击页面右上角的"登录"，登录您的账号<br>' + 
        '3、点击您的头像，进入我的主页<br>' + 
        '4、复制浏览器地址栏 /user/home?id= 后面的数字（网易云 UID）'
    });
}

// 选择要显示哪个数据区
// 参数：要显示的数据区（list、sheet、player）
// 为隐藏初始化的面板重建自定义滚动条
// 这些面板内容由 $box.html() 整体替换，单靠 mCustomScrollbar("update") 不足以修复被清空的内部结构；
// 且插件在 display:none 时初始化会把高度算成 0，必须在元素可见时清掉旧残留后再 init 才会恢复滚动。
// 注意：不能直接调 mCustomScrollbar("destroy")，因为它在内部状态被破坏时会抛
// "Cannot read properties of undefined (reading 'autoUpdate')" 之类的错，导致 jQuery data 残留、
// 下一次 init 检测到已有 data 就跳过整个 setup、滚动条永远不出现。
// 所以改为手动清理插件插入的 DOM/data/class，再 init。
function initBoxScroll(id) {
    if(rem.isMobile) return;
    var $box = $("#" + id);
    // 清理 jQuery 内部状态
    $box.removeData("mCS");
    $box.off(".mCS");
    // 去掉 mCS 添加的类：含 _mCS_N 编号、mCS-autoHide（autoHide 残留会导致滚动条闪）、
    // mCS_no_scrollbar（重复 init 残留的"无滚动条"标记）、mCS_touch_action、mCustomScrollbar。
    $box.removeClass(function(i, c) {
        return (c && c.match(/(mCS_\S+|mCS-autoHide|mCS_no_scrollbar|mCS_touch_action|mCustomScrollbar)/g) || []).join(" ");
    });
    // 移除 mCS 插入的子节点（wrapper、 滚动条容器）
    $box.children(".mCustomScrollBox, .mCSB_scrollTools_vertical, .mCSB_scrollTools_horizontal").remove();
    // 重新初始化（此时 data 已清，init 内部 if(!o.data(a)) 为 true，正常建 wrapper）
    // 显式 autoHideScrollbar:false，否则 minimal theme 会自动启用 autoHide 导致"闪屏"。
    $box.mCustomScrollbar({
        theme: "minimal",
        autoHideScrollbar: false,
        advanced: { updateOnContentResize: true }
    });
}

function dataBox(choose) {
    $('.btn-box .active').removeClass('active');
    switch(choose) {
        case "list":    // 显示播放列表
            if($(".btn[data-action='player']").css('display') !== 'none') {
                $("#player").hide();
            } else if ($("#player").css('display') == 'none') {
                $("#player").fadeIn();
            }
            $("#main-list").fadeIn();
            $("#sheet").fadeOut();
            $("#user-sheet").fadeOut();
            $("#search-panel").fadeOut();
            $("#toplist-panel").fadeOut();
            if(rem.dislist == 1 || rem.dislist == rem.playlist) {  // 正在播放
                $(".btn[data-action='playing']").addClass('active');
            } else if(rem.dislist == 0) {  // 搜索
                $(".btn[data-action='search']").addClass('active');
            }
        break;
        
        case "sheet":   // 显示专辑
            if($(".btn[data-action='player']").css('display') !== 'none') {
                $("#player").hide();
            } else if ($("#player").css('display') == 'none') {
                $("#player").fadeIn();
            }
            $("#sheet").fadeIn();
            $("#main-list").fadeOut();
            $("#user-sheet").fadeOut();
            $("#search-panel").fadeOut();
            $("#toplist-panel").fadeOut();
            $(".btn[data-action='sheet']").addClass('active');
        break;
        
        case "player":  // 显示播放器
            $("#player").fadeIn();
            $("#sheet").fadeOut();
            $("#user-sheet").fadeOut();
            $("#search-panel").fadeOut();
            $("#toplist-panel").fadeOut();
            $("#main-list").fadeOut();
            $(".btn[data-action='player']").addClass('active');
        break;
        
        case "user-sheet":  // 显示我的歌单
            if($(".btn[data-action='player']").css('display') !== 'none') {
                $("#player").hide();
            } else if ($("#player").css('display') == 'none') {
                $("#player").fadeIn();
            }
            $("#user-sheet").fadeIn();
            if(!rem.isMobile) initBoxScroll("user-sheet");
            $("#sheet").fadeOut();
            $("#main-list").fadeOut();
            $("#search-panel").fadeOut();
            $("#toplist-panel").fadeOut();
            $(".btn[data-action='user-sheet']").addClass('active');
        break;
        
        case "search-panel":  // 显示歌曲搜索
            if($(".btn[data-action='player']").css('display') !== 'none') {
                $("#player").hide();
            } else if ($("#player").css('display') == 'none') {
                $("#player").fadeIn();
            }
            $("#search-panel").fadeIn();
            $("#sheet").fadeOut();
            $("#main-list").fadeOut();
            $("#user-sheet").fadeOut();
            $("#toplist-panel").fadeOut();
            $(".btn[data-action='search']").addClass('active');
        break;
        
        case "toplist":  // 显示推荐
            if($(".btn[data-action='player']").css('display') !== 'none') {
                $("#player").hide();
            } else if ($("#player").css('display') == 'none') {
                $("#player").fadeIn();
            }
            $("#toplist-panel").fadeIn();
            if(!rem.isMobile) initBoxScroll("toplist-panel");
            $("#sheet").fadeOut();
            $("#main-list").fadeOut();
            $("#user-sheet").fadeOut();
            $("#search-panel").fadeOut();
            $(".btn[data-action='toplist']").addClass('active');
        break;
    }
}

// 将当前歌曲加入播放历史
// 参数：要添加的音乐
function addHis(music) {
    if(rem.playlist == 2) return true;  // 在播放“播放记录”列表则不作改变
    
    if(musicList[2].item.length > 300) musicList[2].item.length = 299; // 限定播放历史最多是 300 首
    
    if(music.id !== undefined && music.id !== '') {
        // 检查历史数据中是否有这首歌，如果有则提至前面
        for(var i=0; i<musicList[2].item.length; i++) {
            if(musicList[2].item[i].id == music.id && musicList[2].item[i].source == music.source) {
                musicList[2].item.splice(i, 1); // 先删除相同的
                i = musicList[2].item.length;   // 找到了，跳出循环
            }
        }
    }
    
    // 再放到第一位
    musicList[2].item.unshift(music);
    
    playerSavedata('his', musicList[2].item);  // 保存播放历史列表
}

// 初始化播放列表
function initList() {
    // 登陆过，那就读取出用户的歌单，并追加到系统歌单的后面
    if(playerReaddata('uid')) {
        rem.uid = playerReaddata('uid');
        rem.uname = playerReaddata('uname');
        rem.uavatar = playerReaddata('uavatar') || '';
        // musicList.push(playerReaddata('ulist'));
        var tmp_ulist = playerReaddata('ulist');    // 读取本地记录的用户歌单
        
        if(tmp_ulist) musicList.push.apply(musicList, tmp_ulist);   // 追加到系统歌单的后面
    }
    
    // 显示所有的歌单
    for(var i=1; i<musicList.length; i++) {
        
        if(i == 1) {    // 正在播放列表
            // 读取正在播放列表
            var tmp_item = playerReaddata('playing');
            if(tmp_item) {  // 读取到了正在播放列表
                musicList[i].item = tmp_item;
                mkPlayer.defaultlist = 1;   // 默认显示正在播放列表
            } else {
                musicList[i].item = musicList[i].item;
            }
            
        } else if(i == 2) { // 历史记录列表
            // 读取历史记录
            var tmp_item = playerReaddata('his');
            musicList[i].item = tmp_item? tmp_item: musicList[i].item;
            
         // 列表不是用户列表，并且信息为空，需要ajax读取列表
        }else if(!musicList[i].creatorID && (musicList[i].item == undefined || (i>2 && musicList[i].item.length == 0))) {   
            musicList[i].item = [];
            if(musicList[i].id) {   // 列表ID已定义
                // ajax获取列表信息
                ajaxPlayList(musicList[i].id, i);
            } else {    // 列表 ID 未定义
                if(!musicList[i].name) musicList[i].name = '未命名';
            }
        }
        
        // 在前端显示出来
        addSheet(i, musicList[i].name, musicList[i].cover);
    }
    
    // 登陆了，但歌单又没有，说明是在刷新歌单
    if(playerReaddata('uid') && !tmp_ulist) {
        ajaxUserList(rem.uid);
        return true;
    }
    
    // 首页显示默认列表
    if(mkPlayer.defaultlist >= musicList.length) mkPlayer.defaultlist = 1;  // 超出范围，显示正在播放列表
    
    if(musicList[mkPlayer.defaultlist].isloading !== true)  loadList(mkPlayer.defaultlist);
    
    // 显示最后一项登陆条
    sheetBar();
}

// 清空用户的同步列表
function clearUserlist() {
    if(!rem.uid) return false;
    
    // 查找用户歌单起点
    for(var i=1; i<musicList.length; i++) {
        if(musicList[i].creatorID !== undefined && musicList[i].creatorID == rem.uid) break;    // 找到了就退出
    }
    
    // 删除记忆数组
    musicList.splice(i, musicList.length - i); // 先删除相同的
    musicList.length = i;
    
    // 刷新列表显示
    clearSheet();
    initList();
}

// 更新底部播放信息 / 欢迎语
function updatePlayInfo(music) {
    if(music && music.name) {
        var text = music.name + (music.artist ? ' - ' + music.artist : '');
        $('#play-info').addClass('playing').find('.play-name').text(text);
        $('#player-welcome').stop(true, true).fadeOut(400);
        $('#player').removeClass('is-empty').addClass('is-playing');
    } else {
        $('#play-info').removeClass('playing').find('.play-name').text('欢迎使用桃子味🍑Player在线音乐播放器');
        $('#player-welcome').stop(true, true).fadeIn(400);
        $('#player').removeClass('is-playing').addClass('is-empty');
    }
}

// 清空当前显示的列表
function clearDislist() {
    musicList[rem.dislist].item.length = 0;  // 清空内容
    if(rem.dislist == 1) {  // 正在播放列表
        playerSavedata('playing', '');  // 清空本地记录
        $(".sheet-item[data-no='1'] .sheet-cover").attr('src', 'images/player_cover.png');    // 恢复正在播放的封面
    } else if(rem.dislist == 2) {   // 播放记录
        playerSavedata('his', '');  // 清空本地记录
    }
    layer.msg('列表已被清空');
    dataBox("sheet");    // 在主界面显示出音乐专辑
}

// 刷新播放列表，为正在播放的项添加正在播放中的标识
function refreshSheet() {
    // 调试信息输出
    if(mkPlayer.debug) {
        console.log("开始播放列表 " + musicList[rem.playlist].name + " 中的歌曲");
    }
    
    $(".sheet-playing").removeClass("sheet-playing");        // 移除其它的正在播放
    
    $(".sheet-item[data-no='" + rem.playlist + "']").addClass("sheet-playing"); // 添加样式
}

// 播放器本地存储信息
// 参数：键值、数据
function playerSavedata(key, data) {
    key = 'mkPlayer2_' + key;    // 添加前缀，防止串用
    data = JSON.stringify(data);
    // 存储，IE6~7 不支持HTML5本地存储
    if (window.localStorage) {
        localStorage.setItem(key, data);	
    }
}

// 播放器读取本地存储信息
// 参数：键值
// 返回：数据
function playerReaddata(key) {
    if(!window.localStorage) return '';
    key = 'mkPlayer2_' + key;
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch(e) {
        return '';
    }
}
