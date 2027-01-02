//! Windows 11 shows its menu of window layouts only over what says that it is a maximize button, and a page
//! can't say that. So a small window lies over the button that the page draws. Nothing is drawn in it. It gets
//! the mouse instead of the page, and tells the page when to show that the mouse is there.

use std::mem::size_of;

use windows::{
    Win32::{
        Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, RECT, WPARAM},
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            Controls::WM_MOUSELEAVE,
            HiDpi::{GetDpiForWindow, GetSystemMetricsForDpi},
            Input::KeyboardAndMouse::{TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT, TrackMouseEvent},
            Shell::{DefSubclassProc, SetWindowSubclass},
            WindowsAndMessaging::{
                CREATESTRUCTW, CreateWindowExW, DefWindowProcW, GWLP_USERDATA, GetClientRect, GetParent, GetWindowLongPtrW, HTMAXBUTTON, HWND_TOP, IsZoomed, PostMessageW,
                RegisterClassExW, SC_MAXIMIZE, SC_RESTORE, SM_CYFRAME, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SetWindowLongPtrW, SetWindowPos, WINDOW_EX_STYLE, WM_CREATE,
                WM_NCDESTROY, WM_NCHITTEST, WM_NCLBUTTONDBLCLK, WM_NCLBUTTONDOWN, WM_NCLBUTTONUP, WM_NCMOUSELEAVE, WM_NCMOUSEMOVE, WM_SIZE, WM_SYSCOMMAND, WNDCLASSEXW, WS_CHILD,
                WS_CLIPSIBLINGS, WS_VISIBLE,
            },
        },
    },
    core::{PCWSTR, Result, w},
};

const CLASS: PCWSTR = w!("LOVE_MAXIMIZE");
/// As in `titleBar.ts` of the app. Maximize is the second button from the right.
const WIDTH: i32 = 46;
const HEIGHT: i32 = 48;
const USUAL_DPI: i32 = 96;

struct Button {
    hovered: bool,
    pressed: bool,
    on_hover: Box<dyn Fn(bool)>,
}

/// Call it where the window was made. `on_hover` runs there too.
pub fn cover_maximize(window: HWND, on_hover: impl Fn(bool) + 'static) -> Result<()> {
    let button = Box::new(Button { hovered: false, pressed: false, on_hover: Box::new(on_hover) });
    unsafe {
        let instance = HINSTANCE(GetModuleHandleW(None)?.0);
        RegisterClassExW(&WNDCLASSEXW {
            cbSize: size_of::<WNDCLASSEXW>() as u32,
            lpfnWndProc: Some(on_button_message),
            hInstance: instance,
            lpszClassName: CLASS,
            ..Default::default()
        });
        let button = CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            CLASS,
            PCWSTR::null(),
            WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS,
            0,
            0,
            0,
            0,
            Some(window),
            None,
            Some(instance),
            Some(Box::into_raw(button).cast()),
        )?;
        place(window, button)?;
        SetWindowSubclass(window, Some(on_window_message), 1, button.0 as usize).ok()
    }
}

fn place(window: HWND, button: HWND) -> Result<()> {
    unsafe {
        let mut room = RECT::default();
        GetClientRect(window, &mut room)?;
        let dpi = GetDpiForWindow(window);
        let scaled = |length: i32| (length * dpi as i32 + USUAL_DPI / 2) / USUAL_DPI;
        // The top edge of the window is for changing its size.
        let top = if IsZoomed(window).as_bool() { 0 } else { GetSystemMetricsForDpi(SM_CYFRAME, dpi) };
        SetWindowPos(button, Some(HWND_TOP), room.right - scaled(2 * WIDTH), top, scaled(WIDTH), scaled(HEIGHT) - top, SWP_NOACTIVATE | SWP_NOOWNERZORDER)
    }
}

unsafe extern "system" fn on_window_message(window: HWND, message: u32, w: WPARAM, l: LPARAM, _: usize, button: usize) -> LRESULT {
    // A change of the scale changes the size too.
    if message == WM_SIZE {
        let _ = place(window, HWND(button as _));
    }
    unsafe { DefSubclassProc(window, message, w, l) }
}

unsafe extern "system" fn on_button_message(this: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    unsafe {
        if message == WM_CREATE {
            SetWindowLongPtrW(this, GWLP_USERDATA, (*(l.0 as *const CREATESTRUCTW)).lpCreateParams as isize);
        }
        let data = GetWindowLongPtrW(this, GWLP_USERDATA) as *mut Button;
        if data.is_null() {
            return DefWindowProcW(this, message, w, l);
        }
        match message {
            WM_NCHITTEST => return LRESULT(HTMAXBUTTON as isize),
            WM_NCMOUSEMOVE if !(*data).hovered => {
                let mut leaving = TRACKMOUSEEVENT { cbSize: size_of::<TRACKMOUSEEVENT>() as u32, dwFlags: TME_LEAVE | TME_NONCLIENT, hwndTrack: this, dwHoverTime: 0 };
                let _ = TrackMouseEvent(&mut leaving);
                (*data).hovered = true;
                ((*data).on_hover)(true);
            }
            WM_NCMOUSELEAVE | WM_MOUSELEAVE => {
                (*data).hovered = false;
                (*data).pressed = false;
                ((*data).on_hover)(false);
            }
            // Windows would draw its own button for these.
            WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => {
                (*data).pressed = true;
                return LRESULT(0);
            }
            WM_NCLBUTTONUP => {
                if std::mem::take(&mut (*data).pressed)
                    && let Ok(window) = GetParent(this)
                {
                    let command = if IsZoomed(window).as_bool() { SC_RESTORE } else { SC_MAXIMIZE };
                    let _ = PostMessageW(Some(window), WM_SYSCOMMAND, WPARAM(command as usize), LPARAM(0));
                }
                return LRESULT(0);
            }
            WM_NCDESTROY => {
                SetWindowLongPtrW(this, GWLP_USERDATA, 0);
                drop(Box::from_raw(data));
            }
            _ => {}
        }
        DefWindowProcW(this, message, w, l)
    }
}
