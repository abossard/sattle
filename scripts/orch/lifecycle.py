"""Worker lifecycle data. Missing states and events have no transition."""

_TRANSITIONS = {
    'issue': {
        'planned': {'claim': 'doing', 'block': 'blocked'},
        'doing': {'check': 'verify', 'submit': 'review', 'block': 'blocked'},
        'verify': {'submit': 'review', 'revise': 'doing', 'block': 'blocked'},
        'review': {'record_pass': 'review', 'revise': 'doing', 'merge': 'merged', 'block': 'blocked'},
        'blocked': {'resume': 'doing'},
        'merged': {},
    },
    'pane': {
        'starting': {'work': 'working', 'error': 'errored', 'check_exit': 'starting'},
        'working': {'wait': 'idle', 'ask': 'needs_input', 'finish': 'done', 'error': 'errored'},
        'needs_input': {'work': 'working', 'error': 'errored'},
        'idle': {'work': 'working', 'finish': 'done', 'error': 'errored', 'check_exit': 'idle'},
        'done': {'check_exit': 'done'},
        'errored': {'check_exit': 'errored'},
    },
}


def transition(machine, state, event):
    """Return the next state, or None if this event has no rule at this state."""
    return _TRANSITIONS.get(machine, {}).get(state, {}).get(event)
