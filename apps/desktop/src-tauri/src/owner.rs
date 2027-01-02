//! Asks the computer whether its owner is there: Touch ID or the password on a Mac, Windows Hello on
//! Windows. Linux has nothing that every computer would have.

use serde::Serialize;
use tauri::WebviewWindow;

use crate::Answer;

/// `Ways` in the app.
#[derive(Default, Serialize)]
pub struct Ways {
    #[serde(skip_serializing_if = "Option::is_none")]
    biometrics: Option<&'static str>,
    code: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]
pub enum Asked {
    Yes,
    No,
    /// There is nothing to ask with.
    Unavailable,
}

#[tauri::command(async)]
pub fn owner_look() -> Answer<Ways> {
    system::look()
}

/// Waits until the person is done with the system's own window.
#[tauri::command(async)]
pub fn owner_ask(window: WebviewWindow, reason: &str, only_biometrics: bool) -> Answer<Asked> {
    system::ask(&window, reason, only_biometrics)
}

#[cfg(target_os = "macos")]
mod system {
    use std::sync::mpsc;

    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_foundation::{NSError, NSString};
    use objc2_local_authentication::{LAContext, LAError, LAPolicy};

    use super::*;

    const WITH_PASSWORD: LAPolicy = LAPolicy::DeviceOwnerAuthentication;
    const ONLY_TOUCH_ID: LAPolicy = LAPolicy::DeviceOwnerAuthenticationWithBiometrics;

    pub fn look() -> Answer<Ways> {
        let context = unsafe { LAContext::new() };
        let can = |policy| unsafe { context.canEvaluatePolicy_error(policy) }.is_ok();
        Ok(Ways { biometrics: can(ONLY_TOUCH_ID).then_some("touch"), code: can(WITH_PASSWORD) })
    }

    pub fn ask(_: &WebviewWindow, reason: &str, only_biometrics: bool) -> Answer<Asked> {
        let context = unsafe { LAContext::new() };
        if only_biometrics {
            // No "Use password…", which would do nothing here.
            unsafe { context.setLocalizedFallbackTitle(Some(&NSString::new())) };
        }
        let (tell, told) = mpsc::channel();
        let reply = RcBlock::new(move |yes: Bool, error: *mut NSError| {
            let code = unsafe { error.as_ref() }.map(NSError::code);
            // Nobody listens only if this thread is gone.
            let _ = tell.send(match code.map(LAError) {
                _ if yes.as_bool() => Asked::Yes,
                Some(LAError::PasscodeNotSet | LAError::BiometryNotAvailable | LAError::BiometryNotEnrolled) => Asked::Unavailable,
                _ => Asked::No,
            });
        });
        let policy = if only_biometrics { ONLY_TOUCH_ID } else { WITH_PASSWORD };
        unsafe { context.evaluatePolicy_localizedReason_reply(policy, &NSString::from_str(reason), &reply) };
        told.recv().map_err(|error| error.to_string())
    }
}

#[cfg(windows)]
mod system {
    use windows::{
        Security::Credentials::UI::{UserConsentVerificationResult as Result, UserConsentVerifier, UserConsentVerifierAvailability as Availability},
        Win32::{Foundation::HWND, System::WinRT::IUserConsentVerifierInterop},
        core::{HSTRING, factory},
    };
    use windows_future::IAsyncOperation;

    use super::*;

    /// Windows Hello has a PIN of its own in every case, so it counts as the code.
    pub fn look() -> Answer<Ways> {
        let found = UserConsentVerifier::CheckAvailabilityAsync().and_then(|asked| asked.join()).map_err(|error| error.to_string())?;
        Ok(Ways { biometrics: None, code: matches!(found, Availability::Available | Availability::DeviceBusy) })
    }

    pub fn ask(window: &WebviewWindow, reason: &str, _: bool) -> Answer<Asked> {
        let window = window.hwnd().map_err(|error| error.to_string())?;
        let answer = verify(window, &HSTRING::from(reason)).map_err(|error| error.to_string())?;
        Ok(match answer {
            Result::Verified => Asked::Yes,
            Result::DeviceNotPresent | Result::NotConfiguredForUser | Result::DisabledByPolicy => Asked::Unavailable,
            _ => Asked::No,
        })
    }

    fn verify(window: HWND, reason: &HSTRING) -> windows::core::Result<Result> {
        // Over our window. Windows 10 doesn't know this, and there the other one opens in front of everything.
        let over_window = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()
            .and_then(|verifier| unsafe { verifier.RequestVerificationForWindowAsync::<IAsyncOperation<Result>>(window, reason) });
        over_window.or_else(|_| UserConsentVerifier::RequestVerificationAsync(reason))?.join()
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod system {
    use super::*;

    pub fn look() -> Answer<Ways> {
        Ok(Ways::default())
    }

    pub fn ask(_: &WebviewWindow, _: &str, _: bool) -> Answer<Asked> {
        Ok(Asked::Unavailable)
    }
}
