//! The desktop app: a window with the web build, and what a browser can't do for it.
//! The page reaches these commands through `src/bridge.ts`.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod database;
mod owner;
#[cfg(windows)]
mod snap;

use std::{error::Error, fs, time::Duration};

use database::Database;
use keyring::v1::{Entry, Error as KeyringError};
use serde::Serialize;
use serde_json::{Map, Value};
use tauri::{
    AppHandle, Manager, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    webview::{NewWindowResponse, PageLoadEvent},
    window::Color,
};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

type Answer<T> = Result<T, String>;

const BRIDGE: &str = include_str!("../../dist/bridge.js");
/// Longer than the page waits, so this only ends what nobody waits for any more.
const ANSWER_WITHIN: Duration = Duration::from_secs(60);

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // Its script would ask for the right to open links from the page. `on_new_window` does it instead.
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .invoke_handler(tauri::generate_handler![window_paint, window_drag, window_minimize, window_maximize, window_maximized, window_close, sql_exec, sql_run, sql_all, secret_read, secret_write, secret_remove, owner::owner_look, owner::owner_ask, file_save, file_pick, send])
        .setup(|app| Ok(open(app.handle())?))
        .run(tauri::generate_context!())
        .expect("Love could not start");
}

fn open(app: &AppHandle) -> Result<(), Box<dyn Error>> {
    let folder = app.path().app_data_dir()?;
    fs::create_dir_all(&folder)?;
    app.manage(Database::open(&folder.join("love.db"))?);
    app.manage(reqwest::Client::builder().timeout(ANSWER_WITHIN).build()?);

    let (from_link, from_page) = (app.clone(), app.clone());
    let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
        .title("Love")
        .inner_size(1200.0, 860.0)
        .min_inner_size(380.0, 560.0)
        .initialization_script(BRIDGE)
        // Links go to the browser, and nothing but the app is ever shown in this window.
        .on_new_window(move |url, _| {
            open_in_browser(&from_link, &url);
            NewWindowResponse::Deny
        })
        .on_navigation(move |url| {
            let ours = url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost");
            if !ours {
                open_in_browser(&from_page, url);
            }
            ours
        })
        .on_page_load(|window, page| {
            if page.event() == PageLoadEvent::Started
                && let Err(error) = window.state::<Database>().roll_back()
            {
                eprintln!("The last page left the database open: {error}");
            }
        });
    // The page goes up under the buttons. At this height they are in the middle of its top 48 points, see `titleBar.ts` in the app.
    #[cfg(target_os = "macos")]
    let window = window
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(tauri::LogicalPosition::new(18.0, 26.0));
    // The page draws the title bar, see `WindowButtons` in the app. The shadow also brings the round corners.
    #[cfg(windows)]
    let window = window.decorations(false).shadow(true).additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --remote-debugging-port=9222");
    #[cfg_attr(not(windows), allow(unused_variables))]
    let window = window.build()?;
    #[cfg(windows)]
    {
        let page = window.clone();
        snap::cover_maximize(window.hwnd()?, move |hovered| {
            if let Err(error) = page.eval(format!("dispatchEvent(new CustomEvent('love-maximize-hovered', {{ detail: {hovered} }}))")) {
                eprintln!("The page doesn't know where the mouse is: {error}");
            }
        })?;
    }
    Ok(())
}

fn open_in_browser(app: &AppHandle, url: &Url) {
    if !matches!(url.scheme(), "https" | "http") {
        return;
    }
    if let Err(error) = app.opener().open_url(url.as_str(), None::<&str>) {
        eprintln!("The link could not be opened: {error}");
    }
}

// `async` keeps the window responsive: the others would run where it is drawn.

/// Doesn't change light or dark of the window, because the page asks the window what the computer has.
#[tauri::command(async)]
fn window_paint(window: WebviewWindow, color: &str) -> Answer<()> {
    let color = color.parse::<Color>().map_err(|error| error.to_string())?;
    window.set_background_color(Some(color)).map_err(|error| error.to_string())
}

// For the title bar, which is a part of the page on Windows and on the Mac.

#[tauri::command(async)]
fn window_drag(window: WebviewWindow) -> Answer<()> {
    window.start_dragging().map_err(|error| error.to_string())
}

#[tauri::command(async)]
fn window_minimize(window: WebviewWindow) -> Answer<()> {
    window.minimize().map_err(|error| error.to_string())
}

#[tauri::command(async)]
fn window_maximize(window: WebviewWindow) -> Answer<()> {
    let maximized = window.is_maximized().map_err(|error| error.to_string())?;
    if maximized { window.unmaximize() } else { window.maximize() }.map_err(|error| error.to_string())
}

#[tauri::command(async)]
fn window_maximized(window: WebviewWindow) -> Answer<bool> {
    window.is_maximized().map_err(|error| error.to_string())
}

#[tauri::command(async)]
fn window_close(window: WebviewWindow) -> Answer<()> {
    window.close().map_err(|error| error.to_string())
}

#[tauri::command(async)]
fn sql_exec(database: State<'_, Database>, source: &str) -> Answer<()> {
    database.exec(source)
}

#[tauri::command(async)]
fn sql_run(database: State<'_, Database>, source: &str, values: Vec<Value>) -> Answer<()> {
    database.run(source, values)
}

#[tauri::command(async)]
fn sql_all(database: State<'_, Database>, source: &str, values: Vec<Value>) -> Answer<Vec<Map<String, Value>>> {
    database.all(source, values)
}

/// The keychain on a Mac, and what is like it elsewhere.
fn secret(app: &AppHandle, name: &str) -> Answer<Entry> {
    Entry::new(&app.config().identifier, name).map_err(keychain_problem)
}

#[tauri::command(async)]
fn secret_read(app: AppHandle, name: &str) -> Answer<Option<String>> {
    match secret(&app, name)?.get_password() {
        Err(KeyringError::NoEntry) => Ok(None),
        read => read.map(Some).map_err(keychain_problem),
    }
}

#[tauri::command(async)]
fn secret_write(app: AppHandle, name: &str, secret: &str) -> Answer<()> {
    self::secret(&app, name)?.set_password(secret).map_err(keychain_problem)
}

#[tauri::command(async)]
fn secret_remove(app: AppHandle, name: &str) -> Answer<()> {
    match secret(&app, name)?.delete_credential() {
        Err(KeyringError::NoEntry) => Ok(()),
        removed => removed.map_err(keychain_problem),
    }
}

fn keychain_problem(error: KeyringError) -> String {
    format!("Love can’t use your keychain. Allow it when your computer asks. ({error})")
}

/// Lets the person choose where the file goes. Nothing happens if they close the window.
#[tauri::command(async)]
fn file_save(app: AppHandle, name: &str, text: &str) -> Answer<()> {
    let Some(chosen) = app.dialog().file().set_file_name(name).add_filter("Love backup", &["json"]).blocking_save_file() else {
        return Ok(());
    };
    let path = chosen.into_path().map_err(|error| error.to_string())?;
    fs::write(path, text).map_err(|error| error.to_string())
}

/// Lets the person choose a file, and returns what is in it.
#[tauri::command(async)]
fn file_pick(app: AppHandle) -> Answer<Option<String>> {
    let Some(chosen) = app.dialog().file().add_filter("Love backup", &["json"]).blocking_pick_file() else {
        return Ok(None);
    };
    let path = chosen.into_path().map_err(|error| error.to_string())?;
    fs::read_to_string(path).map(Some).map_err(|error| error.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Sent {
    status: u16,
    content_type: Option<String>,
    body: String,
}

/// Sends a request to the Love server or an outside service. Fails only when there is no answer.
#[tauri::command]
async fn send(client: State<'_, reqwest::Client>, method: String, url: String, headers: Vec<(String, String)>, body: Option<String>) -> Answer<Sent> {
    let method = method.parse::<reqwest::Method>().map_err(|error| error.to_string())?;
    let mut request = client.request(method, url);
    for (name, value) in headers {
        request = request.header(name, value);
    }
    if let Some(body) = body {
        request = request.body(body);
    }
    let answer = request.send().await.map_err(|error| error.to_string())?;
    let content_type = answer.headers().get(reqwest::header::CONTENT_TYPE).and_then(|value| value.to_str().ok()).map(String::from);
    Ok(Sent { status: answer.status().as_u16(), content_type, body: answer.text().await.map_err(|error| error.to_string())? })
}
