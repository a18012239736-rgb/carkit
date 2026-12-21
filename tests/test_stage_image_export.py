import base64
from unittest.mock import Mock

import pytest

from api.bridge import Bridge


# A single white pixel, encoded as a real RGB PNG.
PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC'
DATA_URL = 'data:image/png;base64,' + PNG


@pytest.fixture
def bridge():
    instance = Bridge.__new__(Bridge)
    instance.save_file_dialog = Mock(return_value=None)
    return instance


@pytest.mark.parametrize('chosen, output', [
    ('配置', '配置.png'), ('配置.PNG', '配置.PNG'), ('数据.xlsx', '数据.xlsx.png'),
])
def test_stage_image_saves_png_only(bridge, tmp_path, chosen, output):
    bridge.save_file_dialog.return_value = str(tmp_path / chosen)
    result = bridge.stage_export_image('测试车/SUV:2026', DATA_URL)
    bridge.save_file_dialog.assert_called_once_with('测试车_SUV_2026-配置阶梯.png', ['PNG (*.png)'])
    assert result == {'ok': True, 'path': str(tmp_path / output)}
    assert (tmp_path / output).read_bytes() == base64.b64decode(PNG)
    assert list(tmp_path.iterdir()) == [tmp_path / output]


def test_stage_image_handles_cancel_and_dialog_error(bridge):
    assert bridge.stage_export_image('', DATA_URL) == {'ok': True, 'cancelled': True}
    bridge.save_file_dialog.return_value = {'error': '无法打开保存对话框'}
    assert bridge.stage_export_image('', DATA_URL) == {'ok': False, 'error': '无法打开保存对话框'}


@pytest.mark.parametrize('invalid', [
    None, 'data:,', 'data:image/jpeg;base64,' + PNG, 'data:image/png;base64,?!',
    'data:image/png;base64,YWJj', DATA_URL[:-4],
])
def test_stage_image_rejects_bad_data_before_save_dialog(bridge, invalid):
    result = bridge.stage_export_image('车型', invalid)
    assert not result['ok'] and result['error']
    bridge.save_file_dialog.assert_not_called()


def test_stage_image_checks_size_before_decoding(bridge, monkeypatch):
    monkeypatch.setattr('api.bridge._MAX_STAGE_PNG_BYTES', 30)
    result = bridge.stage_export_image('车型', DATA_URL)
    assert not result['ok'] and '过大' in result['error']
    bridge.save_file_dialog.assert_not_called()


def test_stage_image_preserves_existing_file_on_failed_or_unconfirmed_overwrite(bridge, tmp_path, monkeypatch):
    path = tmp_path / '已有.png'
    path.write_bytes(b'original')
    bridge.save_file_dialog.return_value = str(path.with_suffix(''))
    assert '已存在' in bridge.stage_export_image('车型', DATA_URL)['error']
    bridge.save_file_dialog.return_value = str(path)
    monkeypatch.setattr('engine.storage.os.replace', Mock(side_effect=OSError('保存中断')))
    assert bridge.stage_export_image('车型', DATA_URL) == {'ok': False, 'error': '保存中断'}
    assert path.read_bytes() == b'original'
    assert list(tmp_path.iterdir()) == [path]
