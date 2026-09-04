
// 建议修改前先备份一下
// 获取 歌曲的网易云音乐ID 或 网易云歌单ID 的方法：
// 先在 js/player.js 中开启调试模式，然后按 F12 打开浏览器的控制台。播放歌曲或点开歌单即可看到相应信息

var musicList = [
    // 以下三个系统预留列表请勿更改，否则可能导致程序无法正常运行！
    // 预留列表：搜索结果
    {
        name: "搜索结果",   // 播放列表名字
        cover: "",          // 播放列表封面
        creatorName: "",        // 列表创建者名字
        creatorAvatar: "",      // 列表创建者头像
        item: []
    },
    // 预留列表：正在播放
    {
        name: "正在播放",   // 播放列表名字
        cover: "",          // 播放列表封面
        creatorName: "",        // 列表创建者名字
        creatorAvatar: "",      // 列表创建者头像
        item: []
    },
    // 预留列表：播放历史
    {
        name: "播放历史",   // 播放列表名字
        cover: "images/history.png",          // 播放列表封面
        creatorName: "",        // 列表创建者名字
        creatorAvatar: "",      // 列表创建者头像
        item: []
    },  
    // 以上三个系统预留列表请勿更改，否则可能导致程序无法正常运行！
    //*********************************************
    // 自定义列表开始，您可以自由添加您的自定义列表
    {
        id: 3778678     // 云音乐热歌榜
    },
    {
        id: 3779629     // 云音乐新歌榜
    },
    {
        id: 4395559     // 华语金曲榜
    },
    {
        id: 64016     // 中国TOP排行榜（内地榜）
    },
    {
        id: 112504     // 中国TOP排行榜（港台榜）
    },
    {
        id: 19723756     // 云音乐飙升榜
    },
    {
        id: 2884035     // "网易原创歌曲榜"
    },
    // 自定义列表教程开始！
    // 方式一：手动创建列表并添加歌曲信息
    // 温馨提示：腾讯、酷狗、百度音乐源的外链有效期较短，因此 url 值应该设置为空，以让程序临时抓取
    {
        name: "自定义列表",   // 播放列表名字
        cover: "https://p3.music.126.net/34YW1QtKxJ_3YnX9ZzKhzw==/2946691234868155.jpg", // 播放列表封面图像
        creatorName: "",        // 列表创建者名字(暂时没用到，可空)
        creatorAvatar: "",      // 列表创建者头像(暂时没用到，可空)
        item: [                 // 这里面放歌曲
            {
                id: "1330348068",  // 音乐ID
                name: "起风了",  // 音乐名字
                artist: "冯沁苑", // 艺术家名字
                album: "起风了",    // 专辑名字
                source: "netease",     // 音乐来源
                url_id: "1330348068",  // 链接ID
                pic_id: "109951163699673355",  // 封面ID
                lyric_id: "1330348068",  // 歌词ID
                pic: "https://p3.music.126.net/diGAyEmpymX8G7JcnElncQ==/109951163699673355.jpg?param=300y300",    // 专辑图片
                url: ""   // mp3链接
            },
            // 下面演示插入各个平台的音乐。。。
            {
                id: "1430583016",
                name: "海底",
                artist: "一支榴莲",
                album: "海底",
                source: "netease",      // 网易云
                url_id: "1430583016",
                pic_id: "109951164799337803",
                lyric_id: "1430583016",
                pic: "https://p3.music.126.net/YRFYXG6YaJfTyy_mQntS4A==/109951164799337803.jpg?param=300y300",
                url: ""
            },
            {
                id: "28285910",
                name: "岁月神偷",
                artist: "金玟岐",
                album: "完美世界",
                source: "netease",      // 网易云
                url_id: "28285910",
                pic_id: "18815942487303143",
                lyric_id: "28285910",
                pic: "https://p3.music.126.net/gWNsPDBbQCQXVNvMdnAH8A==/18815942487303143.jpg?param=300y300",
                url: ""     // 网易云外链有效期较短，插入时 url 设置为空，播放时再临时抓取
            },
            {
                id: "439139384",
                name: "声声慢",
                artist: "崔开潮",
                album: "急驶的马车",
                source: "netease",    // 网易云
                url_id: "439139384",
                pic_id: "109951162807427178",
                lyric_id: "439139384",
                pic: "https://p3.music.126.net/qMiFV8V6zlOSS9D4FLwFMw==/109951162807427178.jpg?param=300y300",
                url: ""
            },
            {
                id: "2a24dea6c74884195fe5b9732fd95ca8",
                name: "小幸运",
                artist: "金玟岐",
                album: "金玟岐翻唱作品集",
                source: "kugou",        // 酷狗
                url_id: "2a24dea6c74884195fe5b9732fd95ca8",
                pic_id: "2a24dea6c74884195fe5b9732fd95ca8",
                lyric_id: "2a24dea6c74884195fe5b9732fd95ca8",
                pic: "http://singerimg.kugou.com/uploadpic/softhead/400/20161226/20161226105135733.jpg",
                url: ""     // 酷狗的外链有效期较短，插入时 url [必须]设置空值，播放时再临时抓取
            },
            {
                id: "569214250",
                name: "借",
                artist: "毛不易",
                album: "平凡的一天",
                source: "netease",        // 网易云
                url_id: "569214250",
                pic_id: "109951163350929740",
                lyric_id: "569214250",
                pic: "https://p3.music.126.net/vmCcDvD1H04e9gm97xsCqg==/109951163350929740.jpg?param=300y300",
                url: ""         // 网易云外链有效期较短，插入时 url 设置为空，播放时再临时抓取
            }  // 列表中最后一首歌大括号后面不要加逗号
        ]
    },
    // 方式二：直接提供网易云歌单ID
    {
        id: 440103454   // 网易云歌单ID
    }   // 播放列表的最后一项大括号后面不要加逗号
];