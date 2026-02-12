<script lang="ts">
	import { startAuthentication, startRegistration } from '@simplewebauthn/browser';

	let step: 'phone' | 'code' | 'passkey' | 'name' = $state('phone');
	let phone = $state('');
	let code = $state('');
	let displayName = $state('');
	let error = $state('');
	let loading = $state(false);
	let userId = $state<string | null>(null);

	// Send verification code
	async function sendCode() {
		if (!phone) {
			error = 'Please enter your phone number';
			return;
		}

		loading = true;
		error = '';

		try {
			const response = await fetch('/api/auth/verify/send', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ phone })
			});

			if (!response.ok) {
				const data = await response.json();
				throw new Error(data.message || 'Failed to send code');
			}

			step = 'code';
		} catch (err: any) {
			error = err.message;
		} finally {
			loading = false;
		}
	}

	// Verify code
	async function verifyCode() {
		if (!code) {
			error = 'Please enter the verification code';
			return;
		}

		loading = true;
		error = '';

		try {
			const response = await fetch('/api/auth/verify/check', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ phone, code })
			});

			if (!response.ok) {
				const data = await response.json();
				throw new Error(data.message || 'Invalid code');
			}

			const data = await response.json();
			userId = data.user.id;

			// Check if user has display name
			if (!data.user.displayName) {
				step = 'name';
			} else {
				// Offer to set up passkey
				step = 'passkey';
			}
		} catch (err: any) {
			error = err.message;
		} finally {
			loading = false;
		}
	}

	// Set display name
	async function setName() {
		if (!displayName) {
			error = 'Please enter a display name';
			return;
		}

		loading = true;
		error = '';

		try {
			const response = await fetch('/api/auth/user', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ displayName })
			});

			if (!response.ok) {
				throw new Error('Failed to set name');
			}

			step = 'passkey';
		} catch (err: any) {
			error = err.message;
		} finally {
			loading = false;
		}
	}

	// Set up passkey
	async function setupPasskey() {
		loading = true;
		error = '';

		try {
			// Get registration options
			const optionsResponse = await fetch('/api/auth/webauthn/register/options', {
				method: 'POST'
			});

			if (!optionsResponse.ok) {
				throw new Error('Failed to get registration options');
			}

			const options = await optionsResponse.json();

			// Start WebAuthn registration
			const attResp = await startRegistration(options);

			// Verify registration
			const verifyResponse = await fetch('/api/auth/webauthn/register/verify', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					response: attResp,
					expectedChallenge: options.challenge
				})
			});

			if (!verifyResponse.ok) {
				throw new Error('Failed to verify registration');
			}

			// Success! Reload page
			window.location.href = '/';
		} catch (err: any) {
			if (err.name === 'NotAllowedError') {
				error = 'Passkey setup was cancelled';
			} else {
				error = err.message;
			}
		} finally {
			loading = false;
		}
	}

	// Skip passkey for now
	function skipPasskey() {
		window.location.href = '/';
	}
</script>

<article class="name-form-screen">
	<div class="name-form-screen__wrapper">
		{#if step === 'phone'}
			<h2 class="name-form-screen__heading">Welcome!</h2>
			<p class="name-form-screen__description">
				Sign in with your phone number to get started.
			</p>

			{#if error}
				<p class="name-form__error name-form__error--error">{error}</p>
			{/if}

			<form class="form" onsubmit={(e) => { e.preventDefault(); sendCode(); }}>
				<label for="phone" class="form__label">Phone number:</label>
				<div class="form__box">
					<input
						type="tel"
						id="phone"
						class="form__input"
						placeholder="+1234567890"
						bind:value={phone}
						disabled={loading}
					/>
					<button type="submit" class="button button--filled" disabled={loading}>
						{loading ? 'sending...' : 'continue'}
					</button>
				</div>
			</form>
		{:else if step === 'code'}
			<h2 class="name-form-screen__heading">Check your phone</h2>
			<p class="name-form-screen__description">
				Enter the 6-digit code we sent to {phone}
			</p>

			{#if error}
				<p class="name-form__error name-form__error--error">{error}</p>
			{/if}

			<form class="form" onsubmit={(e) => { e.preventDefault(); verifyCode(); }}>
				<label for="code" class="form__label">Verification code:</label>
				<div class="form__box">
					<input
						type="text"
						id="code"
						class="form__input"
						placeholder="000000"
						maxlength="6"
						bind:value={code}
						disabled={loading}
					/>
					<button type="submit" class="button button--filled" disabled={loading}>
						{loading ? 'verifying...' : 'verify'}
					</button>
				</div>
			</form>

			<button class="button" onclick={() => { step = 'phone'; error = ''; }} style="margin-top: 1rem;">
				← Back
			</button>
		{:else if step === 'name'}
			<h2 class="name-form-screen__heading">Almost there!</h2>
			<p class="name-form-screen__description">
				Choose a display name for the chat
			</p>

			{#if error}
				<p class="name-form__error name-form__error--error">{error}</p>
			{/if}

			<form class="form" onsubmit={(e) => { e.preventDefault(); setName(); }}>
				<label for="name" class="form__label">Display name:</label>
				<div class="form__box">
					<input
						type="text"
						id="name"
						class="form__input"
						placeholder="Your name"
						bind:value={displayName}
						disabled={loading}
					/>
					<button type="submit" class="button button--filled" disabled={loading}>
						{loading ? 'saving...' : 'continue'}
					</button>
				</div>
			</form>
		{:else if step === 'passkey'}
			<h2 class="name-form-screen__heading">Set up a passkey?</h2>
			<p class="name-form-screen__description">
				Passkeys let you sign in quickly and securely on this device using Face ID, Touch ID, or
				your device PIN.
			</p>

			{#if error}
				<p class="name-form__error name-form__error--error">{error}</p>
			{/if}

			<button class="button button--filled" onclick={setupPasskey} disabled={loading} style="width: 100%; margin-bottom: 1rem;">
				{loading ? 'Setting up...' : 'Set up passkey'}
			</button>

			<button class="button" onclick={skipPasskey} disabled={loading} style="width: 100%;">
				Skip for now
			</button>
		{/if}
	</div>
</article>
