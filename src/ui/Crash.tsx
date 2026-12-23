/** The last safety net: the page broke, so say so and give one thing to do */
export function Crash() {
  // a reload keeps the rig from the address, so when that didn't help the next try starts clean
  const again = () => {
    let tried = false
    try {
      tried = sessionStorage.getItem('rig-crash') === '1'
      sessionStorage.setItem('rig-crash', tried ? '0' : '1')
    } catch {
      /* no storage, so just reload */
    }
    if (tried) history.replaceState(null, '', location.pathname)
    location.reload()
  }
  return (
    <div className="boot" role="alert">
      <b>Something broke</b>
      <p>That one's on me, not you. Load the page again and it should come back.</p>
      <button type="button" className="btn boot-btn" onClick={again}>
        Load it again
      </button>
    </div>
  )
}
