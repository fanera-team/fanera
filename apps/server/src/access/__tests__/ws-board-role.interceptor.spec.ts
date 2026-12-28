import type { Role } from '@fanera/contracts';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of } from 'rxjs';
import { RequireRole } from '../require-role.decorator.js';
import { WsBoardRoleInterceptor } from '../ws/ws-board-role.interceptor.js';

class EventHandler {
  @RequireRole({ board: 'editor' })
  update(): unknown {
    return null;
  }

  open(): unknown {
    return null;
  }

  @RequireRole({ workspace: 'viewer' })
  workspace(): unknown {
    return null;
  }
}

@RequireRole({ board: 'viewer' })
class ClassEventHandler {
  read(): unknown {
    return null;
  }

  @RequireRole({ board: 'editor' })
  write(): unknown {
    return null;
  }
}

type HandlerClass = { prototype: object };

function methodOf(cls: HandlerClass, name: string): () => unknown {
  return Reflect.get(cls.prototype, name) as () => unknown;
}

type ContextOptions = {
  cls?: HandlerClass;
  role?: Role | null;
};

function createContext(
  handler: () => unknown,
  { cls = EventHandler, role }: ContextOptions = {},
): ExecutionContext {
  return {
    getClass: () => cls,
    getHandler: () => handler,
    switchToWs: () => ({
      getClient: () => ({ data: role === undefined ? {} : { role } }),
    }),
  } as unknown as ExecutionContext;
}

function createNext(called: () => void): CallHandler {
  return {
    handle: () => {
      called();
      return of('handler-result');
    },
  };
}

describe('WsBoardRoleInterceptor', () => {
  const reflector = new Reflector();
  const interceptor = new WsBoardRoleInterceptor(reflector);

  function run(
    context: ExecutionContext,
    called: () => void = vi.fn(),
  ): Promise<unknown> {
    return firstValueFrom(interceptor.intercept(context, createNext(called)));
  }

  it('пропускает событие без @RequireRole', async () => {
    const called = vi.fn();
    const result = await run(
      createContext(methodOf(EventHandler, 'open')),
      called,
    );

    expect(result).toBe('handler-result');
    expect(called).toHaveBeenCalledOnce();
  });

  it('отказывает в ack FORBIDDEN, если роли не хватает', async () => {
    const called = vi.fn();
    const result = await run(
      createContext(methodOf(EventHandler, 'update'), { role: 'viewer' }),
      called,
    );

    expect(result).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(called).not.toHaveBeenCalled();
  });

  it('пропускает, если роль достаточна: editor и owner', async () => {
    for (const role of ['editor', 'owner'] as const) {
      const called = vi.fn();
      const result = await run(
        createContext(methodOf(EventHandler, 'update'), { role }),
        called,
      );

      expect(result).toBe('handler-result');
      expect(called).toHaveBeenCalledOnce();
    }
  });

  it('учитывает требование класса, а требование метода его переопределяет', async () => {
    const viewerRead = await run(
      createContext(methodOf(ClassEventHandler, 'read'), {
        cls: ClassEventHandler,
        role: 'viewer',
      }),
    );
    expect(viewerRead).toBe('handler-result');

    const viewerWrite = await run(
      createContext(methodOf(ClassEventHandler, 'write'), {
        cls: ClassEventHandler,
        role: 'viewer',
      }),
    );
    expect(viewerWrite).toEqual({ ok: false, code: 'FORBIDDEN' });

    const editorWrite = await run(
      createContext(methodOf(ClassEventHandler, 'write'), {
        cls: ClassEventHandler,
        role: 'editor',
      }),
    );
    expect(editorWrite).toBe('handler-result');
  });

  it.each([
    ['роль не задана', {}],
    ['роль null', { role: null }],
  ] as const)('без роли в socket.data отказывает: %s', async (_, options) => {
    const called = vi.fn();
    const result = await run(
      createContext(methodOf(EventHandler, 'update'), options),
      called,
    );

    expect(result).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(called).not.toHaveBeenCalled();
  });

  it('падает явно на неподдерживаемом scope workspace', () => {
    expect(() =>
      interceptor.intercept(
        createContext(methodOf(EventHandler, 'workspace')),
        createNext(vi.fn()),
      ),
    ).toThrow('workspace');
  });
});
