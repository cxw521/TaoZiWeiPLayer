<?php
/**************************************************
 * MKOnlinePlayer v2.3
 * 后台音乐数据抓取模块
 * 编写：mengkun(http://mkblog.cn)
 * 时间：2017-9-9
 * 特别感谢 @metowolf 提供的 Meting.php
 *************************************************/

define('HTTPS', true);    // 如果您的网站启用了https，请将此项置为“true”
define('DEBUG', false);      // 是否开启调试模式，正常使用时请将此项置为“false”

define('NCM_API', 'http://127.0.0.1:3001');    // NeteaseCloudMusicApi 服务地址（与 Vue-mmPlayer 相同的播放接口）





/*****************************************************************************************************/
if(!defined('DEBUG') || DEBUG !== true) error_reporting(0); // 屏蔽服务器错误

require_once('plugns/Meting.php');

use Metowolf\Meting;

$source = getParam('source', 'netease');  // 歌曲源
if($source == 'kugou' || $source == 'baidu') define('NO_HTTPS', true);    // 酷狗和百度音乐源暂不支持 https
$API = new Meting($source);

$API->format(true); // 启用格式化功能


switch(getParam('types'))   // 根据请求的 Api，执行相应操作
{
    case 'url':   // 获取歌曲链接
        $id = getParam('id');  // 歌曲ID
        
        if($source == 'netease') {  // 网易云源使用 NeteaseCloudMusicApi
            $song = json_decode(ncm_get('/song/url', array('id' => $id)), true);
            $url = isset($song['data'][0]['url']) ? $song['data'][0]['url'] : '';
            echojson(json_encode(array('url' => $url)));
            break;
        }
        
        $data = $API->url($id);
        
        echojson($data);
        break;
        
    case 'pic':   // 获取歌曲封面
        $id = getParam('id');  // 歌曲ID
        
        if($source == 'netease') {  // 网易云源使用 NeteaseCloudMusicApi
            $song = json_decode(ncm_get('/song/detail', array('ids' => $id)), true);
            $url = isset($song['songs'][0]['al']['picUrl']) ? $song['songs'][0]['al']['picUrl'] : '';
            echojson(json_encode(array('url' => $url)));
            break;
        }
        
        $data = $API->pic($id);
        
        echojson($data);
        break;
    
    case 'lyric':       // 获取歌词
        $id = getParam('id');  // 歌曲ID
        
        if($source == 'netease') {  // 网易云源使用 NeteaseCloudMusicApi
            $lyric = json_decode(ncm_get('/lyric', array('id' => $id)), true);
            $text = isset($lyric['lrc']['lyric']) ? $lyric['lrc']['lyric'] : '';
            echojson(json_encode(array('lyric' => $text)));
            break;
        }
        
        $data = $API->lyric($id);
        
        echojson($data);
        break;
        
    case 'download':    // 下载歌曲(弃用)
        $fileurl = getParam('url');  // 链接
        
        header('location:'.$fileurl);
        exit();
        break;
    
    case 'userlist':    // 获取用户歌单列表
        $uid = getParam('uid');  // 用户ID
        if(!preg_match('/^\d+$/', $uid)) { echojson('{"code":400}'); break; }   // 非数字 uid 直接拒绝
        
        $data = ncm_get('/user/playlist', array('uid' => $uid));
        if($data === false) $data = '{"code":400}';
        
        echojson($data);
        break;
        
    case 'playlist':    // 获取歌单中的歌曲
        $id = getParam('id');  // 歌单ID
        
        if($source == 'netease') {  // 网易云源使用 NeteaseCloudMusicApi
            $data = ncm_get('/playlist/detail', array('id' => $id));
            if($data === false) $data = '{"code":400}';
            echojson($data);
            break;
        }
        
        $data = $API->format(false)->playlist($id);
        
        echojson($data);
        break;
     
    case 'toplist':    // 云音乐特色榜
        $data = ncm_get('/toplist/detail');
        if($data === false) $data = '{"code":400}';
        echojson($data);
        break;
        
    case 'personalized':    // 热门歌单推荐
        $data = ncm_get('/personalized');
        if($data === false) $data = '{"code":400}';
        echojson($data);
        break;
     
    case 'searchhot':   // 搜索热词
        $res = json_decode(ncm_get('/search/hot'), true);
        $hots = array();
        if(isset($res['result']['hots'])) {
            foreach(array_slice($res['result']['hots'], 0, 8) as $h) {
                if(isset($h['first'])) $hots[] = $h['first'];
            }
        }
        echojson(json_encode($hots));
        break;
     
    case 'search':  // 搜索歌曲
        $s = getParam('name');  // 歌名
        $limit = getParam('count', 20);  // 每页显示数量
        $pages = getParam('pages', 1);  // 页码
        
        if($source == 'netease') {  // 网易云源使用 NeteaseCloudMusicApi
            $offset = ($pages - 1) * $limit;
            $res = json_decode(ncm_get('/search', array('keywords' => $s, 'limit' => $limit, 'offset' => $offset)), true);
            $list = array();
            if(isset($res['result']['songs'])) {
                foreach($res['result']['songs'] as $song) {
                    $list[] = array(
                        'id' => $song['id'],
                        'name' => $song['name'],
                        'artist' => array(isset($song['artists'][0]['name']) ? $song['artists'][0]['name'] : (isset($song['ar'][0]['name']) ? $song['ar'][0]['name'] : '')),
                        'album' => isset($song['album']['name']) ? $song['album']['name'] : (isset($song['al']['name']) ? $song['al']['name'] : ''),
                        'source' => 'netease',
                        'url_id' => $song['id'],
                        'pic_id' => $song['id'],
                        'lyric_id' => $song['id']
                    );
                }
            }
            echojson(json_encode($list));
            break;
        }
        
        $data = $API->search($s, $pages, $limit);
        
        echojson($data);
        break;
        
    default:
        echo '<!doctype html><html><head><meta charset="utf-8"><title>信息</title><style>* {font-family: microsoft yahei}</style></head><body> <h2>MKOnlinePlayer</h2><h3>Github: https://github.com/mengkunsoft/MKOnlineMusicPlayer</h3><br>';
        if(!defined('DEBUG') || DEBUG !== true) {   // 非调试模式
            echo '<p>Api 调试模式已关闭</p>';
        } else {
            echo '<p><font color="red">您已开启 Api 调试功能，正常使用时请在 api.php 中关闭该选项！</font></p><br>';
            
            echo '<p>PHP 版本：'.phpversion().' （本程序要求 PHP 5.4+）</p><br>';
            
            echo '<p>服务器函数检查</p>';
            echo '<p>curl_exec: '.checkfunc('curl_exec',true).' （用于获取音乐数据）</p>';
            echo '<p>file_get_contents: '.checkfunc('file_get_contents',true).' （用于获取音乐数据）</p>';
            echo '<p>json_decode: '.checkfunc('json_decode',true).' （用于后台数据格式化）</p>';
            echo '<p>hex2bin: '.checkfunc('hex2bin',true).' （用于数据解析）</p>';
            echo '<p>openssl_encrypt: '.checkfunc('openssl_encrypt',true).' （用于数据解析）</p>';
        }
        
        echo '</body></html>';
}

/**
 * 检测服务器函数支持情况
 * @param $f 函数名
 * @param $m 是否为必须函数
 * @return 
 */
function checkfunc($f,$m = false) {
	if (function_exists($f)) {
		return '<font color="green">可用</font>';
	} else {
		if ($m == false) {
			return '<font color="black">不支持</font>';
		} else {
			return '<font color="red">不支持</font>';
		}
	}
}

/**
 * 获取GET或POST过来的参数
 * @param $key 键值
 * @param $default 默认值
 * @return 获取到的内容（没有则为默认值）
 */
function getParam($key, $default='')
{
    return trim($key && is_string($key) ? (isset($_POST[$key]) ? $_POST[$key] : (isset($_GET[$key]) ? $_GET[$key] : $default)) : $default);
}

/**
 * 使用 curl 抓取远程内容（带 UA 与超时）
 * @param $url 目标地址
 * @return 抓取到的内容，失败返回 false
 */
function curl_get($url) {
    $ch = curl_init();
    curl_setopt_array($ch, array(
        CURLOPT_URL => $url,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        CURLOPT_REFERER => 'https://music.163.com/',
    ));
    $data = curl_exec($ch);
    $errno = curl_errno($ch);
    curl_close($ch);
    if($errno !== 0 || $data === false) return false;
    return $data;
}

/**
 * 转发请求到 NeteaseCloudMusicApi（与 Vue-mmPlayer 相同的播放接口）
 * @param $path 接口路径（如 /song/url）
 * @param $params 查询参数数组
 * @return 接口返回的原始 JSON 字符串，失败返回 false
 */
function ncm_get($path, $params = array()) {
    $url = NCM_API . $path;
    if(!empty($params)) $url .= '?' . http_build_query($params);
    return curl_get($url);
}

/**
 * 输出一个json或jsonp格式的内容
 * @param $data 数组内容
 */
function echojson($data)    //json和jsonp通用
{
    header('Content-type: application/json');
    $callback = getParam('callback');
    
    if(defined('HTTPS') && HTTPS === true && !defined('NO_HTTPS')) {    // 替换链接为 https
        $data = str_replace('http:\/\/', 'https:\/\/', $data);
        $data = str_replace('http://', 'https://', $data);
    }
    
    if($callback) //输出jsonp格式
    {
        die(htmlspecialchars($callback).'('.$data.')');
    } else {
        die($data);
    }
}